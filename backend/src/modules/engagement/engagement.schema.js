const { z } = require('zod');

const id = z.string().regex(/^\d+$/, 'id must be a positive integer').transform(Number).refine((n) => n > 0);
const numericId = z.coerce.number().int().positive();

const target = {
  targetType: z.enum(['feed_post', 'comment', 'forum_thread', 'forum_reply']),
  targetId: numericId,
};

const commentList = z.object({ query: z.object(target) });

const commentCreate = z.object({
  body: z.object({
    ...target,
    body: z.string().trim().min(1).max(5000),
    parentId: numericId.optional(),
  }),
});

const commentId = z.object({ params: z.object({ id }) });

const like = z.object({ body: z.object(target) });

const follow = z.object({ params: z.object({ id: z.string().trim().min(1).max(51) }) });

const share = z.object({
  params: z.object({ id }),
  body: z.object({ comment: z.string().max(500).optional() }),
});

const replyList = z.object({ params: z.object({ id }) });

const replyCreate = z.object({
  params: z.object({ id }),
  body: z.object({
    body: z.string().trim().min(1).max(20000),
    parentId: numericId.optional(),
  }),
});

const replyDelete = z.object({ params: z.object({ id, replyId: numericId }) });

module.exports = {
  commentList, commentCreate, commentId, like, follow, share, replyList, replyCreate, replyDelete,
};
