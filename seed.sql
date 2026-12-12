-- Demonstrācijas dati. Datumi ir 7 un 8 dienas pēc izpildes.
BEGIN;
INSERT INTO aircraft(model,registration_number,capacity) VALUES
 ('Airbus A220-300','YL-DEMO1',145),('Boeing 737-800','YL-DEMO2',189),('Airbus A320','YL-DEMO3',180) ON CONFLICT DO NOTHING;
INSERT INTO flights(flight_number,departure_airport,arrival_airport) VALUES
 ('DE101','RIX','LHR'),('DE202','RIX','CDG'),('DE303','RIX','BER'),('DE404','RIX','HEL') ON CONFLICT DO NOTHING;
INSERT INTO flight_schedules(flight_id,aircraft_id,departure_time,arrival_time)
SELECT f.id,a.id, ((CURRENT_DATE + v.days + v.tm) AT TIME ZONE 'Europe/Riga'),
 ((CURRENT_DATE + v.days + v.tm) AT TIME ZONE 'Europe/Riga') + v.duration
FROM (VALUES ('DE101','YL-DEMO1',7,TIME '08:00',INTERVAL '3 hours'),
 ('DE202','YL-DEMO2',7,TIME '12:00',INTERVAL '2 hours 45 minutes'),
 ('DE303','YL-DEMO3',7,TIME '17:00',INTERVAL '2 hours'),
 ('DE404','YL-DEMO1',8,TIME '09:00',INTERVAL '1 hour 10 minutes')) v(num,reg,days,tm,duration)
JOIN flights f ON f.flight_number=v.num JOIN aircraft a ON a.registration_number=v.reg
ON CONFLICT DO NOTHING;
INSERT INTO prices(schedule_id,ticket_class,amount,currency)
SELECT s.id,v.cls,v.amount,'EUR' FROM flight_schedules s JOIN flights f ON f.id=s.flight_id
JOIN (VALUES ('DE101','Economy',89.99),('DE101','Business',249.99),('DE202','Economy',119.99),('DE202','Business',299.99),('DE303','Economy',69.99),('DE303','Business',199.99),('DE404','Economy',59.99),('DE404','Business',149.99)) v(num,cls,amount) ON v.num=f.flight_number
WHERE s.departure_time>now() ON CONFLICT DO NOTHING;
-- Demonstrācijas pasažieris bez paroles (nevar autorizēties) un viena biļete.
INSERT INTO users(name,email) VALUES ('Demo Passenger','airport-demo@example.com') ON CONFLICT DO NOTHING;
INSERT INTO tickets(user_id,schedule_id,price_id,seat_number)
SELECT u.id,s.id,p.id,'1A' FROM users u
JOIN flights f ON f.flight_number='DE101'
JOIN flight_schedules s ON s.flight_id=f.id
JOIN prices p ON p.schedule_id=s.id AND p.ticket_class='Economy'
WHERE u.email='airport-demo@example.com' AND s.departure_time>now() AND s.status='Scheduled'
AND NOT EXISTS (SELECT 1 FROM tickets t WHERE t.schedule_id=s.id AND t.seat_number='1A')
AND (SELECT count(*) FROM tickets t WHERE t.schedule_id=s.id)<(SELECT capacity FROM aircraft WHERE id=s.aircraft_id)
ORDER BY s.departure_time DESC LIMIT 1 ON CONFLICT DO NOTHING;
-- Savu autorizējamo lietotāju izveido aplikācijas reģistrācijas formā.
COMMIT;
