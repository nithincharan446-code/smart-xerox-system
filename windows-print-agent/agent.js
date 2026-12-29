import 'dotenv/config';
import axios from 'axios';
import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
const api=axios.create({baseURL:process.env.API_URL||'http://localhost:5000',headers:{Authorization:`Bearer ${process.env.OWNER_JWT}`},timeout:30000});
const sumatra=process.env.SUMATRA_PDF||'C:\\Program Files\\SumatraPDF\\SumatraPDF.exe';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function run(exe,args){return new Promise((resolve,reject)=>{const p=spawn(exe,args,{windowsHide:true,stdio:'ignore'});p.once('error',reject);p.once('exit',code=>code===0?resolve():reject(new Error(`Print process exited with code ${code}`)))})}
async function processJob(job){const temp=path.join(os.tmpdir(),`smart-xerox-${job.id}${path.extname(job.originalName)}`);try{console.log('Downloading',job.originalName);const response=await api.get(`/api/orders/${job.id}/file`,{responseType:'arraybuffer'});await fs.writeFile(temp,response.data);await api.patch(`/api/orders/${job.id}/status`,{status:'printing'});if(job.mimeType!=='application/pdf')throw new Error('This agent currently prints PDFs only. Convert image files to PDF in a future agent release.');const args=['-print-to-default','-silent',temp];if(process.env.PRINTER_NAME)args.splice(0,0,'-print-to',process.env.PRINTER_NAME);await run(sumatra,args);await api.patch(`/api/orders/${job.id}/status`,{status:'completed'});console.log('Print command completed for',job.id)}catch(e){console.error('Job failed:',e.message);try{await api.patch(`/api/orders/${job.id}/status`,{status:'failed'})}catch{} }finally{await fs.rm(temp,{force:true})}}
async function main(){if(!process.env.OWNER_JWT||process.env.OWNER_JWT.includes('PASTE_'))throw new Error('Set OWNER_JWT in the agent .env file');console.log('Smart Xerox Windows print agent running.');while(true){try{const {data}=await api.get('/api/orders/print-jobs');for(const job of data.jobs||[])await processJob(job)}catch(e){console.error('Agent connection:',e.response?.data?.message||e.message)}await sleep(Number(process.env.POLL_INTERVAL_MS||5000))}}
main().catch(e=>{console.error(e.message);process.exit(1)});
