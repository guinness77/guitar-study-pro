const express=require('express');
const cors=require('cors');
const multer=require('multer');
const fetch=require('node-fetch');
const FormData=require('form-data');
const fs=require('fs');

const APP_VERSION='3.2';
const app=express();
const PORT=3012;
const MVSEP_KEY='8dAurmrXHTDBRfDrCLN6egaCRBuTRb';
const MVSEP_URL='https://mvsep.com/api';

app.use(cors());
app.use(express.static('.'));
app.use(express.json({limit:'100mb'}));

const upload=multer({dest:'uploads/',limits:{fileSize:100*1024*1024}});
if(!fs.existsSync('uploads')) fs.mkdirSync('uploads');

app.get('/api/health',(req,res)=>res.json({status:'ok',version:APP_VERSION}));

app.get('/api/existing/:filename',async(req,res)=>{
    try{
        const filename=decodeURIComponent(req.params.filename);
        console.log('[/api/existing] Checking:',filename);
        const url=`${MVSEP_URL}/separation/get?hash=${filename}&api_token=${MVSEP_KEY}`;
        const response=await fetch(url);
        const data=await response.json();
        console.log('[/api/existing] Status:',data.status);
        if(data.success&&data.status==='done'){
            const files={};
            if(data.data.files&&Array.isArray(data.data.files)){
                data.data.files.forEach((f)=>{
                    const type=(f.type||'').toLowerCase();
                    if(type.includes('vocals'))files.vocals=f.url;
                    else if(type.includes('accompaniment'))files.other=f.url;
                    else if(type.includes('guitar'))files.guitar=f.url;
                    else if(type.includes('bass'))files.bass=f.url;
                    else if(type.includes('drums'))files.drums=f.url;
                });
            }
            res.json({status:'done',audio_files:files,hash:data.data.hash});
        }else{
            res.json({status:data.status});
        }
    }catch(e){
        res.status(500).json({error:e.message});
    }
});

app.post('/api/separate',upload.single('audio'),async(req,res)=>{
    console.log('[/api/separate] Request received');
    if(!req.file){
        console.log('[/api/separate] No file uploaded');
        return res.status(400).json({error:'No file'});
    }
    const filePath=req.file.path;
    const model=req.body.model||'bsroformer';
    const sepTypeMap={
        'bsroformer':'63',
        'ensemble_all':'30',
        'ensemble':'28',
        'demucs':'20',
        'htdemucs_ft':'20',
        'htdemucs':'20',
        'spleeter':'2',
        'demucs4_ht':'20',
        'oboe':'31',
        'guitar':'31'
    };
    const sepType=sepTypeMap[model]||'63';
    console.log('[/api/separate] Model:', model, '-> sep_type:', sepType, 'File:', req.file.originalname);
    try{
        const formData=new FormData();
        formData.append('audiofile',fs.createReadStream(filePath),req.file.originalname);
        formData.append('api_token',MVSEP_KEY);
        formData.append('sep_type',sepType);
        
        console.log('[/api/separate] Sending to MVSEP...');
        const response=await fetch(MVSEP_URL+'/separation/create',{
            method:'POST',
            body:formData
        });
        
        const result=await response.json();
        console.log('[/api/separate] MVSEP Response:', JSON.stringify(result).substring(0,500));
        fs.unlinkSync(filePath);
        
        if(result.success){
            res.json({success:true,task_id:result.data.hash});
        }else{
            res.status(500).json({error:result.data?.message||result.errors?.[0]||'API error'});
        }
    }catch(error){
        console.error('[/api/separate] Error:', error.message);
        if(fs.existsSync(filePath)) fs.unlinkSync(filePath);
        res.status(500).json({error:error.message});
    }
});

app.get('/api/status/:taskId',async(req,res)=>{
    try{
        const url=`${MVSEP_URL}/separation/get?hash=${req.params.taskId}&api_token=${MVSEP_KEY}`;
        const response=await fetch(url);
        const data=await response.json();
        console.log('MVSEP Status:', JSON.stringify(data).substring(0,2000));
        
        if(data.success && (data.status==='done' || data.status==='completed')){
            const files = {};
            console.log('Full data.data:', JSON.stringify(data.data).substring(0,2000));
            
            if(data.data){
                // Direct URL fields
                if(data.data.guitar) files.guitar = data.data.guitar;
                if(data.data.bass) files.bass = data.data.bass; 
                if(data.data.drums) files.drums = data.data.drums;
                if(data.data.other) files.other = data.data.other;
                if(data.data.vocals) files.vocals = data.data.vocals;
                
                // Files array with details
                if(data.data.files && Array.isArray(data.data.files)){
                    data.data.files.forEach((f, idx) => {
                        console.log(`File ${idx}:`, JSON.stringify(f));
                        const type = (f.type || '').toLowerCase();
                        const download = (f.download || f.name || f.file_name || '').toLowerCase();
                        const dlUrl = f.url || f.link || f.download_url || '';
                        
                        console.log(`Processing: type=${type}, url=${dlUrl}`);
                        
                        if(type.includes('vocals') || type.includes('voc')) files.vocals = dlUrl;
                        else if(type.includes('bass')) files.bass = dlUrl;
                        else if(type.includes('drums') || type.includes('drum')) files.drums = dlUrl;
                        else if(type.includes('guitar')) files.guitar = dlUrl;
                        else if(type.includes('piano')) files.piano = dlUrl;
                        else if(type.includes('other') || type.includes('accompaniment') || type.includes('instrumental')) files.other = dlUrl;
                        else files.misc = dlUrl;
                    });
                }
                
                // files as object
                if(data.data.files && typeof data.data.files === 'object' && !Array.isArray(data.data.files)){
                    Object.keys(data.data.files).forEach(k => {
                        if(typeof data.data.files[k] === 'string'){
                            files[k] = data.data.files[k];
                        }
                    });
                }
                
                // Try input_file for download URL
                if(data.data.input_file && data.data.input_file.url){
                    files.mix = data.data.input_file.url;
                }
            }
            
            console.log('Extracted files:', files);
            res.json({status:'done',audio_files:files,hash:data.data?.hash});
        }else{
            res.json({status:data.status||'waiting',progress:data.data?.queue_count ? Math.round((1 - data.data.queue_count/20) * 100) : 0});
        }
    }catch(error){
        console.error('Status error:', error.message);
        res.status(500).json({error:error.message});
    }
});

app.get('/api/download',async(req,res)=>{
    try{
        const {url} = req.query;
        if(!url) return res.status(400).json({error:'No URL provided'});
        console.log('Downloading:', url);
        const response=await fetch(url);
        const buffer=await response.buffer();
        const contentType=response.headers.get('content-type')||'audio/mpeg';
        console.log('Content-Type:', contentType, 'Size:', buffer.length);
        res.setHeader('Content-Type',contentType);
        res.setHeader('Content-Length',buffer.length);
        res.send(buffer);
    }catch(error){
        console.error('Download error:', error.message);
        res.status(500).json({error:error.message});
    }
});

app.get('/api/get_stems/:taskId',async(req,res)=>{
    try{
        const url=`${MVSEP_URL}/separation/get?hash=${req.params.taskId}&api_token=${MVSEP_KEY}`;
        const response=await fetch(url);
        const data=await response.json();
        console.log('Get stems response:', JSON.stringify(data).substring(0,2000));
        
        if(data.success && data.status==='done'){
            res.json({success:true,data:data.data,files:data.data?.files || []});
        }else{
            res.json({success:false,status:data.status});
        }
    }catch(error){
        res.status(500).json({error:error.message});
    }
});

app.listen(PORT,()=>console.log('Backend: http://localhost:'+PORT));
