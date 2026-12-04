SELECT
 public.evaluate_feed_quality('hi','none',NULL,NULL) IS NOT NULL AS greeting_removed,
 public.evaluate_feed_quality('🔥🔥','none',NULL,NULL) IS NOT NULL AS emoji_only_removed,
 public.evaluate_feed_quality('spam spam spam spam spam','none',NULL,NULL) IS NOT NULL AS repetition_removed,
 public.evaluate_feed_quality('Why does zero divided by zero have no unique answer?','none',NULL,NULL) IS NULL AS math_question_kept,
 public.evaluate_feed_quality('','image','https://example.org/photo.jpg',NULL) IS NULL AS photo_kept,
 public.evaluate_feed_quality('hi','video','https://example.org/reel.mp4',NULL) IS NULL AS reels_exempt;