import { randomBytes, scrypt, timingSafeEqual, createHmac } from 'node:crypto';
import { promisify } from 'node:util';
const derive = promisify(scrypt);
export class HttpError extends Error { constructor(status,message){super(message);this.status=status;} }
export function str(value, max, label){if(typeof value!=='string'||!value.trim()||value.trim().length>max)throw new HttpError(400,`${label}: nederīga vērtība`);return value.trim();}
export function email(value){const s=str(value,150,'E-pasts').toLowerCase();if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s))throw new HttpError(400,'Nepareizs e-pasts');return s;}
export function password(value){if(typeof value!=='string'||value.length<8||value.length>128)throw new HttpError(400,'Parolei jābūt 8–128 rakstzīmēm');return value;}
export function positive(value,label='ID'){if(!/^\d+$/.test(String(value))||!Number.isSafeInteger(Number(value))||Number(value)<1||Number(value)>2147483647)throw new HttpError(400,`${label}: nederīgs skaitlis`);return Number(value);}
export function seat(value){const s=str(value,10,'Sēdvieta').toUpperCase();if(!/^[1-9][0-9]{0,2}[A-F]$/.test(s))throw new HttpError(400,'Sēdvietas piemērs: 12A');return s;}
export async function hashPassword(value){const salt=randomBytes(16).toString('hex');const key=await derive(password(value),salt,64);return `${salt}:${key.toString('hex')}`;}
export async function verifyPassword(value,stored){if(typeof value!=='string'||value.length>128||!stored||!/^\w{32}:[a-f0-9]{128}$/.test(stored))return false;const [salt,hash]=stored.split(':');const key=await derive(value,salt,64);return timingSafeEqual(key,Buffer.from(hash,'hex'));}
function signature(value,secret){if(typeof secret!=='string'||secret.length<32)throw new Error('AUTH_SECRET must contain at least 32 characters');return createHmac('sha256',secret).update(value).digest('base64url');}
export function signSession(id,secret,now=Date.now()){const body=Buffer.from(JSON.stringify({id,exp:Math.floor(now/1000)+3600*8})).toString('base64url');return `${body}.${signature(body,secret)}`;}
export function verifySession(token,secret,now=Date.now()){if(typeof token!=='string'||token.length>1024)return null;try{const [body,sig,extra]=token.split('.');if(!body||!sig||extra!==undefined)return null;const a=Buffer.from(sig),b=Buffer.from(signature(body,secret));if(a.length!==b.length||!timingSafeEqual(a,b))return null;const p=JSON.parse(Buffer.from(body,'base64url').toString());return Number.isSafeInteger(p.id)&&p.id>0&&p.exp>Math.floor(now/1000)?p.id:null;}catch{return null;}}
export function getCookie(header='',name='airport_session'){return header.split(';').map(x=>x.trim()).find(x=>x.startsWith(`${name}=`))?.slice(name.length+1);}
