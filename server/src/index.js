import 'dotenv/config';
import express from 'express';
import http from 'node:http';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import {Server} from 'socket.io';
import {v4 as uuid} from 'uuid';
import fs from 'node:fs';
import path from 'node:path';
import {initDb,pool} from './db.js';
import auth from './routes/auth.js';
import orders from './routes/orders.js';
import business from './routes/business.js';

const app=express(),server=http.createServer(app);
const io=new Server(server,{cors:{origin:true,methods:['GET','POST','PATCH','DELETE']}});

app.use(helmet({crossOriginResourcePolicy:{policy:'cross-origin'}}));
app.use(cors({origin:true,credentials:false}));
app.use(express.json({limit:'20kb'}));
app.use((req,res,next)=>{req.io=io;next()});
app.use('/api',rateLimit({windowMs:15*60*1000,limit:500,standardHeaders:true,legacyHeaders:false}));

app.get('/api/health',(req,res)=>res.json({ok:true,service:'smart-xerox-api',time:new Date().toISOString()}));
app.use('/api/auth',auth);

app.post('/api/sessions',async(req,res,next)=>{try{const id=uuid();await pool.query('INSERT INTO upload_sessions (id,expires_at) VALUES (?,DATE_ADD(NOW(),INTERVAL 30 MINUTE))',[id]);res.status(201).json({sessionId:id,expiresIn:1800})}catch(e){next(e)}});

app.use('/api/orders',orders);
app.use('/api/business',business);

app.get('/api/stats',async(req,res,next)=>{try{const [rows]=await pool.query("SELECT COUNT(*) total,SUM(status IN ('pending','approved','queued','printing')) pending,SUM(status='completed') completed FROM orders");res.json({stats:{total:Number(rows[0].total||0),pending:Number(rows[0].pending||0),completed:Number(rows[0].completed||0),pages:0}})}catch(e){next(e)}});

const uploadDir=path.resolve(process.env.UPLOAD_DIR||'./uploads');
setInterval(async()=>{try{const hours=Math.max(1,Number(process.env.FILE_RETENTION_HOURS||24));const [rows]=await pool.query('SELECT id,stored_name FROM orders WHERE created_at < DATE_SUB(NOW(), INTERVAL ? HOUR)',[hours]);for(const r of rows){const f=path.join(uploadDir,r.stored_name);if(fs.existsSync(f))fs.unlinkSync(f)}if(rows.length)await pool.query('DELETE FROM orders WHERE created_at < DATE_SUB(NOW(), INTERVAL ? HOUR)',[hours]);await pool.query('DELETE FROM upload_sessions WHERE expires_at<NOW()')}catch(e){console.error('Retention cleanup error:',e.message)}},60*60*1000).unref();

const clientDist=path.resolve('../client/dist');
if(fs.existsSync(clientDist)){
  app.use(express.static(clientDist));
  app.get('*',(req,res,next)=>{
    if(req.path.startsWith('/api')||req.path.startsWith('/uploads'))return next();
    res.sendFile(path.join(clientDist,'index.html'));
  });
}

app.use((err,req,res,next)=>{console.error(err);if(err.code==='LIMIT_FILE_SIZE')return res.status(413).json({message:`File exceeds ${process.env.MAX_FILE_MB||20} MB limit`});res.status(400).json({message:err.message||'Request failed'})});

const port=Number(process.env.PORT||5000);
initDb().then(()=>server.listen(port,()=>console.log(`Smart Xerox API listening on ${port}`))).catch(e=>{console.error('Database connection failed:',e.message);process.exit(1)});
