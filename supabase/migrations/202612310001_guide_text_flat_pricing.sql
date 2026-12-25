-- Stored copies of two built-in guides still describe plans and grace periods. Only untouched titles are rewritten.
update platform_settings set value = (
  select jsonb_agg(case
    when g->>'id' = 'vg-101' and g->>'title' = 'Add a school and choose its plan' then g || '{"title":"Add a school and set its price","summary":"Create a school, set what it pays and its admin login.","steps":["Open Overview & Subscriptions","Click + Add School","Fill school, city and admin email","Enter the amount, Monthly or Yearly, and save"]}'::jsonb
    when g->>'id' = 'vg-102' and g->>'title' = 'Grace periods and read-only lockout' then g || '{"title":"Payments, billing emails and lockout","summary":"Record a payment, set up billing emails and see when a school is signed out.","steps":["Open Billing And Lockout Rules and set up the emails","A school is signed out after 5 full days unpaid","Record the money with Mark Paid on Schools And Billing","Check it on Payment History"]}'::jsonb
    else g end order by n)
  from jsonb_array_elements(value) with ordinality as t(g, n)
)
where key = 'video_guides' and jsonb_typeof(value) = 'array' and jsonb_array_length(value) > 0;
