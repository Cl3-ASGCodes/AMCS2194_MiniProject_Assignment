const { z } = require('zod');
const { supported } = require('../../utils/i18n');

const language = z.string().refine((l) => supported().includes(l), 'Unsupported language');
const json10k = z.record(z.any()).refine((o) => JSON.stringify(o).length <= 10_000, 'Too large (max 10 KB)');

const updateProfile = z.object({
  body: z.object({
    displayName: z.string().trim().max(100).nullable(),
    bio: z.string().max(1000).nullable(),
    profileSkin: z.string().trim().max(100).nullable(),
    landingPageConfig: json10k.nullable(),
  }).partial().refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
});

const updateSettings = z.object({
  body: z.object({
    language,
    country: z.string().length(2).regex(/^[A-Za-z]{2}$/).transform((c) => c.toUpperCase()).nullable(),
    birthDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d) < new Date() && new Date(d).getFullYear() > 1900, 'Invalid date').nullable(),
    tutorialDismissed: z.boolean(),
  }).partial().refine((b) => Object.keys(b).length > 0, 'Nothing to update'),
});

const avatar = z.object({ body: z.object({ key: z.string().max(300) }) });
const deleteAccount = z.object({ body: z.object({ password: z.string().min(1).max(128) }) });
const byUsername = z.object({ params: z.object({ username: z.string().min(3).max(50) }) });

module.exports = { updateProfile, updateSettings, avatar, deleteAccount, byUsername };
