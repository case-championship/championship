SELECT current_database() AS database, current_user AS db_user, current_setting('server_version') AS postgres;
SELECT s.name, b.id AS branch, b.address, count(DISTINCT m.id) AS masters,
 count(DISTINCT ms.service_id) AS services, count(DISTINCT ms.id) AS rates
FROM public.salons s JOIN public.branches b ON b.salon_id=s.id
LEFT JOIN public.masters m ON m.branch_id=b.id LEFT JOIN public.master_services ms ON ms.master_id=m.id
GROUP BY b.id,s.name ORDER BY b.id;
SELECT (SELECT count(*) FROM public.clients) AS clients, (SELECT count(*) FROM public.employees) AS employees,
 (SELECT count(*) FROM public.appointments) AS appointments,
 (SELECT count(*) FROM public.master_schedules) AS shifts,
 (SELECT count(*) FROM public.master_ratings) AS master_ratings,
 (SELECT count(*) FROM public.client_punctuality_ratings) AS client_ratings;
SELECT a.id, coalesce(i.visit_key,'a-'||a.id) AS visit, st.name AS status,
 a.starts_at AT TIME ZONE 'Europe/Moscow' AS starts_msk, a.ends_at AT TIME ZONE 'Europe/Moscow' AS ends_msk,
 a.master_id, a.service_id, coalesce(i.booked_price,p.price) AS price
FROM public.appointments a JOIN public.appointment_statuses st ON st.id=a.status_id
JOIN public.master_services p USING(master_id,service_id)
LEFT JOIN vas_app.appointment_info i ON i.appointment_id=a.id ORDER BY a.id DESC LIMIT 10;
