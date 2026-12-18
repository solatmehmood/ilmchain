-- Label rename only: the "Executive Principal" role is now called "School Owner" in the product. The db role stays 'group'.
-- Updates the stored Enterprise plan wording; no schema change.
update public.plan_configs
set tagline = replace(tagline, 'Executive Principal', 'School Owner'),
    highlights = replace(highlights::text, 'Executive Principal', 'School Owner')::jsonb
where tier = 'Enterprise' and (tagline like '%Executive Principal%' or highlights::text like '%Executive Principal%');
