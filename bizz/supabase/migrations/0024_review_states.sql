-- 0024_review_states.sql — Two more states for a post: waiting for a moderator, and refused.
-- Alone in its migration: a new enum value cannot be used in the transaction that adds it.
alter type public.visibility add value if not exists 'pending_review';
alter type public.visibility add value if not exists 'rejected';
