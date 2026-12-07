const { z } = require('zod');
const { supported } = require('../../utils/i18n');

const RESERVED = ['admin', 'administrator', 'root', 'support', 'system', 'moderator', 'staff', 'null', 'undefined', 'me'];
const username = z.string().trim().regex(/^[A-Za-z0-9_]{3,30}$/, '3-30 letters, numbers or underscores')
  .refine((u) => !RESERVED.includes(u.toLowerCase()), 'This username is reserved');
const email = z.string().trim().toLowerCase().email().max(255);
const newPassword = z.string().min(8, 'At least 8 characters').max(128);

const birthDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((d) => !Number.isNaN(Date.parse(d)) && new Date(d) < new Date() && new Date(d).getFullYear() > 1900, 'Invalid date');
const country = z.string().length(2).regex(/^[A-Za-z]{2}$/).transform((c) => c.toUpperCase());

const register = z.object({
  body: z.object({
    username, email, password: newPassword,
    displayName: z.string().trim().max(100).optional(),
    language: z.string().refine((l) => supported().includes(l), 'Unsupported language').optional(),
    birthDate: birthDate.optional(),
    country: country.optional(),
  }),
});
const login = z.object({ body: z.object({ identifier: z.string().trim().min(3).max(255), password: z.string().min(1).max(128) }) });
const token = z.object({ body: z.object({ token: z.string().min(20).max(200) }) });
const forgot = z.object({ body: z.object({ email }) });
const reset = z.object({ body: z.object({ token: z.string().min(20).max(200), password: newPassword }) });
const changePassword = z.object({ body: z.object({ currentPassword: z.string().min(1).max(128), newPassword }) });

module.exports = { register, login, token, forgot, reset, changePassword };
