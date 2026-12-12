// Supabase project for Little Steps (Project Settings > API).
// Both values are safe to publish: the row-level security rules in supabase/schema.sql protect the data.
// Set ai to true once the little-steps-ai edge function and its ANTHROPIC_API_KEY secret are set up.
window.LITTLE_STEPS_CONFIG = {
  url: "https://gfeaahicqoadrdjzmkjg.supabase.co",
  key: "sb_publishable_76YFt2d4r1ZB_1cKPzMUBQ_jG2VBQxR",
  ai: false,
  // Phone notifications (sent by the little-helper-push edge function, every minute).
  push: true,
  // Invite only: sign-up needs the invite code (set in Supabase: public.invite), and there is no "try without an account".
  inviteOnly: true
};
