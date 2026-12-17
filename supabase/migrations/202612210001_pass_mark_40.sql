-- Pass mark is 40% in every role: regrade stored marks (40-49% were stored as F).
update public.exam_marks
set grade = case
  when obtained_marks * 100 >= total_marks * 90 then 'A+'
  when obtained_marks * 100 >= total_marks * 80 then 'A'
  when obtained_marks * 100 >= total_marks * 70 then 'B'
  when obtained_marks * 100 >= total_marks * 60 then 'C'
  when obtained_marks * 100 >= total_marks * 40 then 'D'
  else 'F' end
where total_marks > 0 and obtained_marks is not null;
