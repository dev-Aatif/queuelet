-- Add optional 4-digit Counter Desk PIN to protect business dashboards
alter table public.queuelet_businesses
  add column if not exists desk_pin text;
