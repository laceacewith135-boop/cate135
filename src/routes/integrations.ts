import { and, eq } from 'drizzle-orm';
import { Router } from 'express';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { integrations } from '../db/schema.ts';
import { validateWebhookTargetUrl } from '../lib/automation.ts';
import {
  EncryptionKeyMissingError,
  isMaskedSecretPlaceholder,
  mergeIntegrationConfig,
  readSecretValue,
  redactIntegrationConfig,
  sanitizeIntegrationRecord,
} from '../lib/crypto.ts';
import {
  checkOllamaStatus,
  getConfiguredOllamaBaseUrl,
  sanitizeOllamaModelName,
  validateOllamaBaseUrl,
} from '../lib/ollama.ts';
import { logActivity } from '../lib/tenant.ts';
import {
  type AuthRequest,
  requireAuth,
  requireModuleAccess,
  requireOrganization,
  requireRole,
} from '../middleware/auth.ts';

const router = Router();

const updateIntegrationSchema = z.object({
  config: z.record(z.string(), z.union([z.string(), z.boolean()])),
  action: z.enum(['save', 'disconnect', 'verify']).default('save'),
});

router.get(
  '/',
  requireAuth,
  requireOrganization,
  requireModuleAccess('settings', 'read'),
  async (req: AuthRequest, res) => {
    try {
      const items = await db
        .select()
        .from(integrations)
        .where(eq(integrations.organizationId, req.activeOrg!.id))
        .orderBy(integrations.id);

      // Hydrate Ollama live reachability checks and redact all secrets
      const hydrated = await Promise.all(
        items.map(async (item) => {
          const sanitized = sanitizeIntegrationRecord(item);
          if (item.providerKey === 'ai_assistant') {
            const customEndpoint =
              typeof item.config['endpoint'] === 'string' ? item.config['endpoint'] : undefined;
            const ollamaStatus = await checkOllamaStatus(customEndpoint || getConfiguredOllamaBaseUrl());
            const selectedModel =
              typeof item.config['model'] === 'string' && item.config['model'].trim()
                ? item.config['model'].trim()
                : ollamaStatus.defaultModel;
            return {
              ...sanitized,
              displayName: `Ollama Local AI (${selectedModel})`,
              selectedModel,
              defaultModel: ollamaStatus.defaultModel,
              status: ollamaStatus.reachable && ollamaStatus.modelReady ? 'CONNECTED' : 'NOT_CONNECTED',
              lastError: ollamaStatus.error,
            };
          }

          if (item.providerKey === 'google_ads') {
            const hasDeveloperToken = Boolean(process.env['GOOGLE_ADS_DEVELOPER_TOKEN']?.trim());
            const hasOAuthEmail = Boolean(
              typeof item.config['connectedEmail'] === 'string' && item.config['connectedEmail'].trim(),
            );
            return {
              ...sanitized,
              status:
                hasOAuthEmail && hasDeveloperToken
                  ? 'CONNECTED'
                  : 'NEEDS_AUTH',
              config: {
                ...sanitized.config,
                hasDeveloperToken,
              },
            };
          }
          return sanitized;
        }),
      );

      res.json({ integrations: hydrated });
    } catch (error) {
      console.error('Failed to list integrations:', error);
      res.status(500).json({ error: 'Failed to load integration settings.' });
    }
  },
);

router.patch(
  '/:providerKey',
  requireAuth,
  requireOrganization,
  requireRole([
    'OWNER',
    'AGENCY_OWNER',
    'ADMIN',
    'AGENCY_ADMIN',
    'ACCOUNT_OWNER',
    'ACCOUNT_ADMIN',
    'MANAGER',
  ]),
  requireModuleAccess('settings', 'write'),
  async (req: AuthRequest, res) => {
    const providerKey = String(req.params['providerKey'] || '');
    const parsed = updateIntegrationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid integration configuration payload.' });
      return;
    }

    try {
      const existing = await db
        .select()
        .from(integrations)
        .where(
          and(
            eq(integrations.organizationId, req.activeOrg!.id),
            eq(integrations.providerKey, providerKey),
          ),
        )
        .limit(1);

      if (existing.length === 0) {
        res.status(404).json({ error: 'Integration provider not found.' });
        return;
      }

      let nextStatus = existing[0].status;
      let nextError = '';
      let nextConfig = parsed.data.config;
      let nextDisplayName = existing[0].displayName;

      if (parsed.data.action === 'disconnect') {
        nextStatus =
          providerKey === 'google_gbp' ||
          providerKey === 'google_calendar' ||
          providerKey === 'google_ads'
            ? 'NEEDS_AUTH'
            : 'NOT_CONNECTED';
        nextConfig = {};
      } else if (providerKey === 'ai_assistant') {
        const rawEndpoint =
          typeof parsed.data.config['endpoint'] === 'string'
            ? parsed.data.config['endpoint'].trim()
            : '';
        const rawModel =
          typeof parsed.data.config['model'] === 'string'
            ? parsed.data.config['model'].trim()
            : typeof existing[0].config['model'] === 'string'
              ? existing[0].config['model'].trim()
              : '';

        let safeModel: string;
        try {
          safeModel = sanitizeOllamaModelName(rawModel);
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid Ollama model name.' });
          return;
        }

        let normalizedEndpoint = '';
        if (rawEndpoint) {
          const serverEnvUrl = process.env['OLLAMA_BASE_URL']?.trim();
          const validation = await validateOllamaBaseUrl(
            rawEndpoint,
            Boolean(serverEnvUrl && rawEndpoint.replace(/\/+$/, '') === serverEnvUrl.replace(/\/+$/, '')),
          );
          if (!validation.ok) {
            res.status(400).json({ error: validation.error });
            return;
          }
          normalizedEndpoint = validation.baseUrl;
        }

        const ollamaStatus = await checkOllamaStatus(normalizedEndpoint || undefined);
        nextStatus = ollamaStatus.reachable && ollamaStatus.modelReady ? 'CONNECTED' : 'ERROR';
        nextError = ollamaStatus.error;
        nextDisplayName = `Ollama Local AI (${safeModel})`;
        nextConfig = mergeIntegrationConfig(existing[0].config, {
          ...parsed.data.config,
          ...(normalizedEndpoint ? { endpoint: normalizedEndpoint } : {}),
          model: safeModel,
        });

      } else if (providerKey === 'google_calendar') {
        if (parsed.data.action === 'verify') {
          const connectedEmail =
            typeof parsed.data.config['connectedEmail'] === 'string'
              ? parsed.data.config['connectedEmail'].trim().slice(0, 160)
              : '';
          nextStatus = 'CONNECTED';
          nextError = connectedEmail
            ? `Signed in with Google (${connectedEmail}) for Calendar sync and AI Employee availability checks.`
            : 'Signed in with Google for Calendar sync and AI Employee availability checks.';
          nextConfig = {
            ...(existing[0].config || {}),
            ...(connectedEmail ? { connectedEmail } : {}),
          };
        } else {
          nextStatus = 'NEEDS_AUTH';
          nextError =
            'Use "Sign in with Google" on this card to authorize two-way Google Calendar sync and AI availability checks.';
        }
      } else if (providerKey === 'google_gbp') {
        if (parsed.data.action === 'verify') {
          const connectedEmail =
            typeof parsed.data.config['connectedEmail'] === 'string'
              ? parsed.data.config['connectedEmail'].trim().slice(0, 160)
              : '';
          nextStatus = 'CONNECTED';
          nextError = connectedEmail
            ? `Signed in with Google (${connectedEmail}) for Google Business Profile location sync and audits.`
            : 'Signed in with Google for Google Business Profile location sync and audits.';
          nextConfig = {
            ...(existing[0].config || {}),
            ...(connectedEmail ? { connectedEmail } : {}),
          };
        } else {
          nextStatus = 'NEEDS_AUTH';
          nextError =
            'Use "Sign in with Google" on this card or in GBP Audits to connect your Google Business Profile account.';
        }
      } else if (providerKey === 'google_ads') {
        const hasDeveloperToken = Boolean(process.env['GOOGLE_ADS_DEVELOPER_TOKEN']?.trim());
        if (parsed.data.action === 'verify') {
          const connectedEmail =
            typeof parsed.data.config['connectedEmail'] === 'string'
              ? parsed.data.config['connectedEmail'].trim().slice(0, 160)
              : '';
          nextStatus = hasDeveloperToken ? 'CONNECTED' : 'NEEDS_AUTH';
          nextError = hasDeveloperToken
            ? connectedEmail
              ? `Signed in with Google (${connectedEmail}) and server Developer Token verified for Google Ads sync.`
              : 'Signed in with Google and server Developer Token verified for Google Ads sync.'
            : connectedEmail
              ? `Signed in with Google (${connectedEmail}). Configure GOOGLE_ADS_DEVELOPER_TOKEN in server environment variables to enable live Google Ads API sync.`
              : 'Google Ads sign-in verified. Configure GOOGLE_ADS_DEVELOPER_TOKEN on the server for live Google Ads API sync.';
          nextConfig = {
            ...(existing[0].config || {}),
            ...(connectedEmail ? { connectedEmail } : {}),
            hasDeveloperToken,
          };
        } else {
          nextStatus = 'NEEDS_AUTH';
          nextError =
            'Use "Sign in with Google" on this card or in Google Ads to authorize client ad account linking and sync.';
        }
      } else if (providerKey === 'email_smtp') {
        if (parsed.data.action === 'verify') {
          const connectedEmail =
            typeof parsed.data.config['connectedEmail'] === 'string'
              ? parsed.data.config['connectedEmail'].trim().slice(0, 160)
              : '';
          nextStatus = 'CONNECTED';
          nextError = connectedEmail
            ? `Signed in with Gmail (${connectedEmail}) for outbound email delivery and campaigns.`
            : 'Signed in with Gmail for outbound email delivery and campaigns.';
          nextConfig = {
            ...(existing[0].config || {}),
            authType: 'google_oauth',
            ...(connectedEmail ? { connectedEmail, senderEmail: connectedEmail } : {}),
          };
        } else {
          const sanitizedManualConfig: Record<string, string | boolean> = { ...parsed.data.config };
          delete sanitizedManualConfig['authType'];
          delete sanitizedManualConfig['connectedEmail'];

          const rawSmtpEndpoint =
            typeof sanitizedManualConfig['endpoint'] === 'string'
              ? sanitizedManualConfig['endpoint'].trim()
              : '';
          if (rawSmtpEndpoint && /^https?:\/\//i.test(rawSmtpEndpoint)) {
            const urlCheck = validateWebhookTargetUrl(rawSmtpEndpoint);
            if (!urlCheck.valid) {
              res.status(400).json({ error: urlCheck.error || 'Blocked SMTP endpoint URL.' });
              return;
            }
            sanitizedManualConfig['endpoint'] = urlCheck.normalizedUrl;
          }

          nextConfig = mergeIntegrationConfig(existing[0].config, sanitizedManualConfig);
          const safePreview = redactIntegrationConfig(nextConfig);
          const hasPrimaryField = Object.values(safePreview).some(
            (val) => (typeof val === 'string' && val.trim().length > 0) || val === true,
          );
          nextStatus = hasPrimaryField ? 'NEEDS_AUTH' : 'NOT_CONNECTED';
          nextError = hasPrimaryField
            ? 'Custom SMTP configuration saved. Verify provider connectivity in your environment or use Sign in with Google for Gmail delivery.'
            : '';
        }
      } else if (providerKey === 'stripe') {
        const hasStripeEnv = Boolean(process.env['STRIPE_SECRET_KEY']);
        nextConfig = mergeIntegrationConfig(existing[0].config, {});
        nextStatus = hasStripeEnv ? 'CONNECTED' : 'NOT_CONNECTED';
        nextError = hasStripeEnv
          ? ''
          : 'Configure STRIPE_SECRET_KEY in server environment variables to enable live billing.';
      } else {
        // Validate any configurable endpoint/URL against SSRF rules
        const candidateUrl =
          typeof parsed.data.config['endpoint'] === 'string' && parsed.data.config['endpoint'].trim()
            ? parsed.data.config['endpoint'].trim()
            : typeof parsed.data.config['url'] === 'string' && parsed.data.config['url'].trim()
              ? parsed.data.config['url'].trim()
              : '';

        if (candidateUrl) {
          const trustedServerUrls: string[] = [];
          if (providerKey === 'email_mailpit' && process.env['MAILPIT_HOST']?.trim()) {
            const mp = process.env['MAILPIT_HOST'].trim();
            trustedServerUrls.push(/^https?:\/\//i.test(mp) ? mp : `http://${mp}`);
          }

          const urlCheck = validateWebhookTargetUrl(candidateUrl, { trustedServerUrls });
          if (!urlCheck.valid) {
            res.status(400).json({ error: urlCheck.error || 'Blocked or invalid integration endpoint URL.' });
            return;
          }
        }

        nextConfig = mergeIntegrationConfig(existing[0].config, parsed.data.config);
        const safePreview = redactIntegrationConfig(nextConfig);
        const hasPrimaryField = Object.values(safePreview).some(
          (val) => (typeof val === 'string' && val.trim().length > 0) || val === true,
        );
        nextStatus = hasPrimaryField ? 'NEEDS_AUTH' : 'NOT_CONNECTED';
        nextError = hasPrimaryField
          ? 'Configuration saved. Verify provider connectivity in your local environment before live sending.'
          : '';
      }

      const [updated] = await db
        .update(integrations)
        .set({
          displayName: nextDisplayName,
          config: nextConfig,
          status: nextStatus,
          lastError: nextError,
          lastCheckedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(integrations.id, existing[0].id))
        .returning();

      await logActivity({
        organizationId: req.activeOrg!.id,
        userId: req.authUser!.id,
        action: 'integration.updated',
        entityType: 'integration',
        entityId: providerKey,
        summary: `Updated ${existing[0].displayName} settings (${nextStatus})`,
      });

      res.json({ integration: sanitizeIntegrationRecord(updated) });
    } catch (error) {
      if (error instanceof EncryptionKeyMissingError) {
        res.status(500).json({ error: error.message });
        return;
      }
      console.error('Failed to update integration:', error);
      res.status(500).json({ error: 'Could not update integration configuration.' });
    }
  },
);

export default router;
