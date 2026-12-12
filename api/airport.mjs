import { neon } from '@neondatabase/serverless';
import { HttpError,str,email,password,positive,seat,hashPassword,verifyPassword,signSession,verifySession,getCookie } from '../lib/security.mjs';
const fail=(status,message)=>{throw new HttpError(status,message)};
const cookie=(value,maxAge)=>`airport_session=${value}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=${maxAge}`;
const config={
 users:{fields:['name','email','role'],select:'id,name,email,role,created_at'},
 aircraft:{fields:['model','registration_number','capacity']},
 flights:{fields:['flight_number','departure_airport','arrival_airport']},
 flight_schedules:{fields:['flight_id','aircraft_id','departure_time','arrival_time','status']},
 prices:{fields:['schedule_id','ticket_class','amount','currency']},
 tickets:{fields:['user_id','schedule_id','price_id','seat_number']}
};
function validate(field,value){
 if(['flight_id','aircraft_id','schedule_id','user_id','price_id','capacity'].includes(field))return positive(value,field);
 if(field==='email')return email(value);
 if(field==='seat_number')return seat(value);
 if(field==='role'){if(!['user','admin'].includes(value))fail(400,'Nepareiza loma');return value;}
 if(field==='status'){if(!['Scheduled','Delayed','Cancelled','Departed','Arrived'].includes(value))fail(400,'Nepareizs statuss');return value;}
 if(field==='ticket_class'){if(!['Economy','Business','First'].includes(value))fail(400,'Nepareiza klase');return value;}
 if(field==='amount'){if(!/^\d{1,8}(\.\d{1,2})?$/.test(String(value)))fail(400,'Nepareiza cena');return String(value);}
 if(['departure_time','arrival_time'].includes(field)){if(typeof value!=='string'||!Number.isFinite(Date.parse(value))||!/(Z|[+-]\d\d:\d\d)$/.test(value))fail(400,'Norādi derīgu datumu ar laika joslu');return new Date(value).toISOString();}
 if(['departure_airport','arrival_airport','currency'].includes(field)){const s=str(value,3,field).toUpperCase();if(!/^[A-Z]{3}$/.test(s))fail(400,'Nepieciešami trīs burti');return s;}
 if(['flight_number','registration_number'].includes(field))return str(value,20,field).toUpperCase();
 return str(value,100,field);
}
const ticketSQL = `SELECT t.id,t.seat_number,t.booking_date,t.paid_amount AS amount,t.paid_currency AS currency,p.ticket_class,f.flight_number,f.departure_airport,f.arrival_airport,s.departure_time,s.arrival_time,s.status,a.model FROM tickets t JOIN flight_schedules s ON s.id=t.schedule_id JOIN flights f ON f.id=s.flight_id JOIN aircraft a ON a.id=s.aircraft_id JOIN prices p ON p.id=t.price_id`;
export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 const send=(status,data)=>res.status(status).json(data);
 try{
  const action=String(req.query.action||'');
  const method=req.method;
  if(!['GET','POST','PATCH','DELETE'].includes(method))fail(405,'Metode nav atļauta');
  if(method!=='GET'){
   if(!String(req.headers['content-type']||'').startsWith('application/json'))fail(415,'Nepieciešams JSON');
   if(req.headers['sec-fetch-site']==='cross-site')fail(403,'Pieprasījums liegts');
   if(req.headers.origin){let host;try{host=new URL(req.headers.origin).host;}catch{fail(403,'Nederīga izcelsme');}if(host!==req.headers.host)fail(403,'Pieprasījums liegts');}
  }
  let body=req.body||{};if(typeof body==='string'){try{body=JSON.parse(body)}catch{fail(400,'Nederīgs JSON');}}
  if(!body||typeof body!=='object'||Array.isArray(body))fail(400,'Nederīgi dati');
  if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL missing');
  if(['login','register'].includes(action) && (process.env.AUTH_SECRET||'').length<32)throw new Error('AUTH_SECRET missing or too short');
  const sql=neon(process.env.DATABASE_URL);
  const getUser=async()=>{const id=verifySession(getCookie(req.headers.cookie),process.env.AUTH_SECRET);if(!id)return null;const rows=await sql`SELECT id,name,email,role FROM users WHERE id=${id} AND password_hash IS NOT NULL`;return rows[0]||null;};
  const requireUser=async(admin=false)=>{const u=await getUser();if(!u)fail(401,'Vispirms pieslēdzies');if(admin&&u.role!=='admin')fail(403,'Nepieciešamas administratora tiesības');return u;};
  if(action==='register'&&method==='POST'){
   const name=str(body.name,100,'Vārds'),address=email(body.email),hash=await hashPassword(body.password);
   const rows=await sql`INSERT INTO users(name,email,password_hash) VALUES(${name},${address},${hash}) RETURNING id,name,email,role`;
   res.setHeader('Set-Cookie',cookie(signSession(rows[0].id,process.env.AUTH_SECRET),28800));return send(201,rows[0]);
  }
  if(action==='login'&&method==='POST'){
   const address=email(body.email);password(body.password);
   const [u]=await sql`SELECT id,name,email,role,password_hash FROM users WHERE lower(email)=${address}`;
   if(!u||!await verifyPassword(body.password,u.password_hash))fail(401,'Nepareizs e-pasts vai parole');
   delete u.password_hash;res.setHeader('Set-Cookie',cookie(signSession(u.id,process.env.AUTH_SECRET),28800));return send(200,u);
  }
  if(action==='logout'&&method==='POST'){res.setHeader('Set-Cookie',cookie('',0));return send(200,{ok:true});}
  if(action==='me'&&method==='GET')return send(200,await getUser());
  if(action==='flights'&&method==='GET'){
   const rows=await sql`SELECT s.id,f.flight_number,f.departure_airport,f.arrival_airport,a.model,a.capacity,s.departure_time,s.arrival_time,s.status, GREATEST(0,a.capacity-(SELECT count(*) FROM tickets t WHERE t.schedule_id=s.id))::int AS available, COALESCE((SELECT json_agg(json_build_object('id',p.id,'ticket_class',p.ticket_class,'amount',p.amount,'currency',p.currency) ORDER BY p.amount) FROM prices p WHERE p.schedule_id=s.id),'[]'::json) AS prices FROM flight_schedules s JOIN flights f ON f.id=s.flight_id JOIN aircraft a ON a.id=s.aircraft_id WHERE s.departure_time>now() ORDER BY s.departure_time LIMIT 500`;
   return send(200,rows);
  }
  if(action==='tickets'&&method==='GET'){const u=await requireUser();return send(200,await sql.query(ticketSQL+' WHERE t.user_id=$1 ORDER BY s.departure_time DESC',[u.id]));}
  if(action==='book'&&method==='POST'){
   const u=await requireUser();const schedule=positive(body.schedule_id),price=positive(body.price_id),place=seat(body.seat_number);
   const rows=await sql`INSERT INTO tickets(user_id,schedule_id,price_id,seat_number) VALUES(${u.id},${schedule},${price},${place}) RETURNING id`;
   return send(201,rows[0]);
  }
  if(action==='cancel'&&method==='POST'){
   const u=await requireUser();const id=positive(body.id);const rows=await sql`DELETE FROM tickets t USING flight_schedules s WHERE t.id=${id} AND t.user_id=${u.id} AND t.schedule_id=s.id AND s.departure_time>now() RETURNING t.id`;
   if(!rows.length)fail(404,'Biļete nav atrasta vai reiss jau izlidojis');return send(200,{ok:true});
  }
  if(action==='admin'){
   const u=await requireUser(true);const table=String(req.query.table||'');if(!Object.hasOwn(config,table))fail(400,'Nepareiza tabula');
   const {fields,select='*'}=config[table];
   if(method==='GET')return send(200,await sql.query(`SELECT ${select} FROM ${table} ORDER BY id LIMIT 500`));
   if(method==='DELETE'){
    const id=positive(body.id);if(table==='users'&&id===u.id)fail(400,'Savu administratora kontu dzēst nevar');
    const rows=await sql.query(`DELETE FROM ${table} WHERE id=$1 RETURNING id`,[id]);if(!rows.length)fail(404,'Ieraksts nav atrasts');return send(200,{ok:true});
   }
   if(method==='POST'||method==='PATCH'){
    const names=[...fields],values=fields.map(f=>validate(f,body[f]));
    if(table==='users'&&method==='POST'){names.push('password_hash');values.push(await hashPassword(body.password));}
    if(table==='users'&&method==='PATCH'&&body.password){names.push('password_hash');values.push(await hashPassword(body.password));}
    if(method==='POST'){
     const rows=await sql.query(`INSERT INTO ${table} (${names.join(',')}) VALUES (${names.map((_,i)=>'$'+(i+1)).join(',')}) RETURNING id`,values);return send(201,rows[0]);
    }
    const id=positive(body.id);if(table==='users'&&id===u.id&&body.role!=='admin')fail(400,'Savu administratora lomu mainīt nevar');
    if(table==='aircraft'){const [r]=await sql`SELECT COALESCE(max(n),0)::int AS max_booked FROM (SELECT count(t.id) n FROM flight_schedules s JOIN tickets t ON t.schedule_id=s.id WHERE s.aircraft_id=${id} GROUP BY s.id) q`;if(values[2]<r.max_booked)fail(400,'Ietilpība mazāka par rezervāciju skaitu');}
    if(table==='flight_schedules'){const [r]=await sql`SELECT a.capacity,(SELECT count(*) FROM tickets WHERE schedule_id=${id})::int AS booked FROM aircraft a WHERE a.id=${values[1]}`;if(!r||r.capacity<r.booked)fail(400,'Lidmašīnas ietilpība nepietiekama');}
    const rows=await sql.query(`UPDATE ${table} SET ${names.map((n,i)=>`${n}=$${i+1}`).join(',')} WHERE id=$${values.length+1} RETURNING id`,[...values,id]);if(!rows.length)fail(404,'Ieraksts nav atrasts');return send(200,rows[0]);
   }
  }
  fail(404,'API darbība nav atrasta');
 }catch(err){
  if(err instanceof HttpError)return send(err.status,{error:err.message});
  if(err.code==='23505')return send(409,{error:'Šāds ieraksts, e-pasts vai sēdvieta jau pastāv.'});
  if(err.code==='23503')return send(409,{error:'Saistīts ieraksts nav atrasts vai to nevar dzēst, kamēr tas tiek izmantots.'});
  if(['23514','23502','22001','22007','22003','22P02'].includes(err.code))return send(400,{error:'Dati neatbilst datubāzes nosacījumiem.'});
  if(err.code==='P0001')return send(409,{error:err.message});
  console.error('Airport API error',err.code||err.name,err.message?.split('\n')[0]);return send(500,{error:'Servera kļūda. Pārbaudi Vercel Logs un datubāzes konfigurāciju.'});
 }
}
