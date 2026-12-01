import {createServer} from 'node:http';
import {createInterface} from 'node:readline';
import {statSync} from 'node:fs';
import {localDatabase} from './d1-local.mjs';
if(process.stdin.isTTY)process.stdin.setRawMode(true);
const input=createInterface({input:process.stdin,terminal:false});console.log('Waiting for private runtime configuration on stdin (input is hidden).');
input.once('line',async line=>{const env={...JSON.parse(line),DB:localDatabase()};input.close();if(process.stdin.isTTY)process.stdin.setRawMode(false);createServer(async(req,res)=>{try{const entry=new URL('../dist/server/index.js',import.meta.url);const {default:worker}=await import(entry.href+'?build='+statSync(entry).mtimeMs);const chunks=[];for await(const chunk of req)chunks.push(chunk);const request=new Request('http://127.0.0.1:8787'+req.url,{method:req.method,headers:req.headers,body:['GET','HEAD'].includes(req.method)?undefined:Buffer.concat(chunks)});const response=await worker.fetch(request,env);res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));}catch{res.writeHead(500);res.end('Local server error.');}}).listen(8787,'127.0.0.1',()=>console.log('Website ready at http://127.0.0.1:8787/visual/'));});
