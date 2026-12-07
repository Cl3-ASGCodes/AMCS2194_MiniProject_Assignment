const { z } = require('zod');
const markRead = z.object({ body: z.object({ ids: z.array(z.coerce.number().int().positive()).max(100).optional() }) });
const deviceToken = z.object({ body: z.object({ token: z.string().min(1).max(512), platform: z.enum(['web', 'android', 'ios']).default('web') }) });
const removeDeviceToken = z.object({ body: z.object({ token: z.string().min(1).max(512) }) });
module.exports = { markRead, deviceToken, removeDeviceToken };
