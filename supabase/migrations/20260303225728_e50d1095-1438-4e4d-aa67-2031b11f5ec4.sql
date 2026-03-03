
ALTER TABLE public.ai_assistant_config
  ADD COLUMN IF NOT EXISTS ai_model text DEFAULT 'google/gemini-2.5-flash',
  ADD COLUMN IF NOT EXISTS temperature numeric(3,2) DEFAULT 0.7,
  ADD COLUMN IF NOT EXISTS max_tokens integer DEFAULT 450,
  ADD COLUMN IF NOT EXISTS initial_message text,
  ADD COLUMN IF NOT EXISTS mode text DEFAULT 'automatic',
  ADD COLUMN IF NOT EXISTS working_hours_enabled boolean DEFAULT false,
  ADD COLUMN IF NOT EXISTS working_hours_start time DEFAULT '08:00',
  ADD COLUMN IF NOT EXISTS working_hours_end time DEFAULT '18:00',
  ADD COLUMN IF NOT EXISTS working_days text DEFAULT '1,2,3,4,5',
  ADD COLUMN IF NOT EXISTS out_of_hours_message text;
