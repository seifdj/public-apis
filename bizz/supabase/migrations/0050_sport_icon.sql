-- Bizz: the « Sport et loisirs » icon becomes a ball (2026-12-06). The kettlebell of 0049 read as a padlock
-- at tile size. The app still draws `kettlebell` as the ball for rows not yet updated.
update public.categories set icon = 'ball' where slug = 'sport' and icon = 'kettlebell';
