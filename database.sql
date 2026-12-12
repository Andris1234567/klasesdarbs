-- Izpildīt Neon SQL Editor. Saglabā iepriekšējās sešas tabulas/datus.
BEGIN;
CREATE TABLE IF NOT EXISTS users (
 id SERIAL PRIMARY KEY, name VARCHAR(100) NOT NULL,
 email VARCHAR(150) UNIQUE NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
ALTER TABLE users ADD COLUMN IF NOT EXISTS password_hash TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS role VARCHAR(10) NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin'));
CREATE UNIQUE INDEX IF NOT EXISTS users_email_lower_idx ON users (lower(email));
CREATE TABLE IF NOT EXISTS aircraft (
 id SERIAL PRIMARY KEY, model VARCHAR(100) NOT NULL,
 registration_number VARCHAR(20) UNIQUE NOT NULL, capacity INT NOT NULL CHECK (capacity > 0)
);
CREATE TABLE IF NOT EXISTS flights (
 id SERIAL PRIMARY KEY, flight_number VARCHAR(20) UNIQUE NOT NULL,
 departure_airport VARCHAR(3) NOT NULL, arrival_airport VARCHAR(3) NOT NULL,
 CHECK (departure_airport <> arrival_airport)
);
CREATE TABLE IF NOT EXISTS flight_schedules (
 id SERIAL PRIMARY KEY, flight_id INT NOT NULL REFERENCES flights(id),
 aircraft_id INT NOT NULL REFERENCES aircraft(id), departure_time TIMESTAMPTZ NOT NULL,
 arrival_time TIMESTAMPTZ NOT NULL, status VARCHAR(30) NOT NULL DEFAULT 'Scheduled',
 CHECK (arrival_time > departure_time), UNIQUE (flight_id, departure_time)
);
CREATE TABLE IF NOT EXISTS prices (
 id SERIAL PRIMARY KEY, schedule_id INT NOT NULL REFERENCES flight_schedules(id),
 ticket_class VARCHAR(30) NOT NULL, amount DECIMAL(10,2) NOT NULL CHECK (amount >= 0),
 currency VARCHAR(3) NOT NULL DEFAULT 'EUR', UNIQUE (schedule_id, ticket_class), UNIQUE (id, schedule_id)
);
CREATE TABLE IF NOT EXISTS tickets (
 id SERIAL PRIMARY KEY, user_id INT NOT NULL REFERENCES users(id),
 schedule_id INT NOT NULL REFERENCES flight_schedules(id), price_id INT NOT NULL,
 seat_number VARCHAR(10) NOT NULL, booking_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY (price_id, schedule_id) REFERENCES prices(id, schedule_id), UNIQUE (schedule_id, seat_number)
);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS paid_amount DECIMAL(10,2);
ALTER TABLE tickets ADD COLUMN IF NOT EXISTS paid_currency VARCHAR(3);
UPDATE tickets t SET paid_amount=p.amount, paid_currency=p.currency FROM prices p WHERE t.price_id=p.id AND (t.paid_amount IS NULL OR t.paid_currency IS NULL);
ALTER TABLE tickets ALTER COLUMN paid_amount SET NOT NULL;
ALTER TABLE tickets ALTER COLUMN paid_currency SET NOT NULL;
CREATE INDEX IF NOT EXISTS tickets_user_idx ON tickets(user_id);
CREATE INDEX IF NOT EXISTS schedules_departure_idx ON flight_schedules(departure_time);
-- Vienlaicīgas rezervācijas serializē ar grafika rindas bloķēšanu.
CREATE OR REPLACE FUNCTION airport_ticket_guard() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE cap INT; booked INT; flight_status TEXT; departure TIMESTAMPTZ; fare RECORD;
BEGIN
 IF TG_OP='UPDATE' AND NEW.schedule_id<>OLD.schedule_id THEN
   RAISE EXCEPTION 'Biļetes reisu mainīt nevar; izveido jaunu biļeti' USING ERRCODE='P0001';
 END IF;
 SELECT a.capacity,s.status,s.departure_time INTO cap,flight_status,departure
 FROM flight_schedules s JOIN aircraft a ON a.id=s.aircraft_id
 WHERE s.id=NEW.schedule_id FOR UPDATE OF s;
 IF NOT FOUND THEN RAISE EXCEPTION 'Reiss nav atrasts' USING ERRCODE='P0001'; END IF;
 IF flight_status IS DISTINCT FROM 'Scheduled' OR departure<=now() THEN
   RAISE EXCEPTION 'Reiss nav pieejams rezervācijai' USING ERRCODE='P0001';
 END IF;
 NEW.seat_number=upper(trim(NEW.seat_number));
 IF NEW.seat_number !~ '^[1-9][0-9]{0,2}[A-F]$' THEN
   RAISE EXCEPTION 'Sēdvietas formāts: piemēram, 12A' USING ERRCODE='P0001';
 END IF;
 SELECT count(*) INTO booked FROM tickets WHERE schedule_id=NEW.schedule_id AND id IS DISTINCT FROM NEW.id;
 IF booked>=cap THEN RAISE EXCEPTION 'Brīvu vietu nav' USING ERRCODE='P0001'; END IF;
 IF TG_OP='INSERT' THEN
   SELECT amount,currency INTO fare FROM prices WHERE id=NEW.price_id AND schedule_id=NEW.schedule_id;
   IF NOT FOUND THEN RAISE EXCEPTION 'Cena nav atrasta' USING ERRCODE='P0001'; END IF;
   NEW.paid_amount=fare.amount; NEW.paid_currency=fare.currency;
 ELSIF NEW.price_id IS DISTINCT FROM OLD.price_id THEN
   SELECT amount,currency INTO fare FROM prices WHERE id=NEW.price_id AND schedule_id=NEW.schedule_id;
   IF NOT FOUND THEN RAISE EXCEPTION 'Cena nav atrasta' USING ERRCODE='P0001'; END IF;
   NEW.paid_amount=fare.amount; NEW.paid_currency=fare.currency;
 END IF;
 RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS airport_ticket_guard_trigger ON tickets;
CREATE TRIGGER airport_ticket_guard_trigger BEFORE INSERT OR UPDATE OF schedule_id,price_id,seat_number ON tickets FOR EACH ROW EXECUTE FUNCTION airport_ticket_guard();
COMMIT;
