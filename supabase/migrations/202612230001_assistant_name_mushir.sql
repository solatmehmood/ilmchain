-- Assistant renamed from SkolBuddy to Mushir. Schools that set their own name keep it.
alter table public.schools alter column assistant_name set default 'Mushir';
update public.schools set assistant_name = 'Mushir' where assistant_name = 'SkolBuddy';
