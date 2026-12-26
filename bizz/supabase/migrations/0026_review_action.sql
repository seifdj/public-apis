-- 0026_review_action.sql — One more moderation decision: hiding a review.
-- Alone in its migration: a new enum value cannot be used in the transaction that adds it.
alter type public.moderation_action_kind add value if not exists 'hide_review';
