import 'dotenv/config';
import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import multer from 'multer';
import authRoutes from './routes/auth.js';
import dataRoutes from './routes/data.js';
import operationRoutes from './routes/operations.js';
import { authenticate } from './middleware/auth.js';
import { answerAppHelp } from './services/aiAssistant.js';
import aiRoutes from './routes/ai.js';
import campusRoutes from './routes/campus.js';
import medicalRoutes from './routes/medical.js';
import academicRoutes from './routes/academics.js';
import notificationRoutes from './routes/notifications.js';
import libraryRoutes from './routes/library.js';
import canteenRoutes, { seedCanteenOutlets } from './routes/canteen.js';
import serviceFeedbackRoutes from './routes/serviceFeedback.js';
import classroomRoutes from './routes/classrooms.js';
import eventManagementRoutes from './routes/eventManagement.js';
import meetingAnnouncementRoutes from './routes/meetingAnnouncements.js';
import substituteRoutes from './routes/substitutes.js';
import salaryRoutes from './routes/salaries.js';
import leaveRoutes from './routes/leaves.js';
import scholarshipRoutes from './routes/scholarships.js';
import mentorConnectRoutes from './routes/mentorConnect.js';
import { startLibraryReminderSchedule } from './services/libraryReminders.js';
import { startMentorReminderSchedule } from './services/mentorMeetings.js';
import { modelFor } from './models/Record.js';
import { ensureDemoCanteenStaff } from './services/canteenStaffBootstrap.js';

const app=express();
const PORT=Number(process.env.PORT||5000);
const uploadDir=path.resolve(process.env.UPLOAD_DIR||'uploads');
fs.mkdirSync(uploadDir,{recursive:true});
app.use(helmet({crossOriginResourcePolicy:{policy:'cross-origin'}}));
app.use(cors({origin:(process.env.CLIENT_ORIGIN||'http://localhost:5173').split(',').map(x=>x.trim()),credentials:true}));
app.use(express.json({limit:'8mb'}));
app.use(express.urlencoded({extended:true}));
app.use(morgan('dev'));
app.get('/api/health',(_req,res)=>res.json({status:'ok',service:'VaishnavOne API',database:mongoose.connection.readyState===1?'connected':'disconnected'}));
app.use('/api/auth',authRoutes);
app.use('/api',authenticate);
app.use('/api', (req, res, next) => {
  if (req.user?.role === 'apollo_caretaker' && !req.path.startsWith('/medical') && !req.path.startsWith('/service-feedback') && !req.path.startsWith('/meeting-announcements') && req.path !== '/data/official_information') {
    return res.status(403).json({ error: 'Apollo Caretaker accounts can only access Apollo Shine medical services.' });
  }
  if (req.user?.role === 'librarian' && !req.path.startsWith('/library') && !req.path.startsWith('/service-feedback') && !req.path.startsWith('/notifications') && !req.path.startsWith('/meeting-announcements') && req.path !== '/data/official_information' && req.path !== '/data/event_notifications' && !req.path.startsWith('/uploads')) {
    return res.status(403).json({ error: 'Librarian accounts can only access Library and their own notifications.' });
  }
  if (req.user?.role === 'canteen_staff' && !req.path.startsWith('/canteen') && !req.path.startsWith('/notifications') && !req.path.startsWith('/meeting-announcements') && req.path !== '/data/official_information' && req.path !== '/data/event_notifications') {
    return res.status(403).json({ error: 'Canteen billing staff can only access canteen operations and notifications.' });
  }
  next();
});
app.use('/api/medical', medicalRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/academics', academicRoutes);
app.use('/api/library', libraryRoutes);
app.use('/api/canteen', canteenRoutes);
app.use('/api/service-feedback', serviceFeedbackRoutes);
app.use('/api/classroom-management', classroomRoutes);
app.use('/api/event-management', eventManagementRoutes);
app.use('/api/meeting-announcements', meetingAnnouncementRoutes);
app.use('/api/substitutes', substituteRoutes);
app.use('/api/salaries', salaryRoutes);
app.use('/api/leaves', leaveRoutes);
app.use('/api/scholarships', scholarshipRoutes);
app.use('/api/mentor-connect', mentorConnectRoutes);
app.post('/api/assistant/chat', async (req, res, next) => {
  try {
    const user = req.user;
    const question = String(req.body?.message || '').slice(0, 1200).toLowerCase();
    const context = {};
    const isAdmin = ['super_admin','campus_admin'].includes(user.role);
    const dept = user.department_id || user.academic_department_id;
    if (/complaint|issue|problem|ticket|cmp-[a-z0-9-]+/.test(question)) {
      const codeMatch = question.match(/cmp-[a-z0-9-]+/i);
      const filter = isAdmin ? {} : user.role === 'hod' ? { $or: [{department_id:dept},{academic_department_id:dept}] } : user.role === 'maintenance' || user.role === 'staff' ? { assigned_to:user.id } : { submitted_by: user.id };
      if (codeMatch) filter.code = new RegExp(`^${codeMatch[0]}$`, 'i');
      const rows = await modelFor('complaints').find(filter).select('code title category priority status location created_at').sort({created_at:-1}).limit(5).lean();
      context.complaints = rows;
    }
    if (/gate pass|gatepass|exit|return/.test(question)) {
      const filter = user.role === 'student' ? { student_id: user.id } : user.role === 'hod' || user.role === 'staff' ? (dept ? { department_id: dept } : { _id: '__no_records__' }) : {};
      context.gatePasses = await modelFor('gate_pass_requests').find(filter).select('reason destination departure_at expected_return_at status exit_verified_at return_verified_at').sort({created_at:-1}).limit(5).lean();
    }
    if (/event|fest|workshop|seminar/.test(question)) {
      context.events = await modelFor('events').find({status:'approved'}).select('title category event_date start_time end_time venue_id status').sort({event_date:1}).limit(6).lean();
    }
    if (/hall|venue|book/.test(question)) {
      context.halls = await modelFor('campus_halls').find({is_active:{$ne:false}}).select('name location capacity facilities').limit(8).lean();
    }
    if (/classroom|lab|room/.test(question)) {
      context.classrooms = await modelFor('classrooms').find({is_active:{$ne:false}}).select('room_code name building floor capacity availability_status').limit(8).lean();
    }
    const result = await answerAppHelp({ role:user.role, moduleName:req.body?.module, message:req.body?.message, history:req.body?.history, context:JSON.stringify(context) });
    res.json({ data: { answer: result.answer, provider: result.provider } });
  } catch (error) { next(error); }
});
app.use('/api/ai', aiRoutes);
app.use('/api/campus', campusRoutes);
app.use('/api/data',dataRoutes);
app.use('/api',operationRoutes);
const storage=multer.diskStorage({destination:(_req,_file,cb)=>cb(null,uploadDir),filename:(req,file,cb)=>{const ext=path.extname(file.originalname).slice(0,12);cb(null,`${Date.now()}-${Math.random().toString(36).slice(2)}${ext}`);}});
const upload=multer({storage,limits:{fileSize:Number(process.env.MAX_UPLOAD_MB||10)*1024*1024},fileFilter:(_req,file,cb)=>{const ok=/^(image\/(jpeg|png|webp|gif)|application\/pdf)$/.test(file.mimetype);cb(ok?null:new Error('Only images and PDF files are allowed'),ok);}});
app.post('/api/uploads',authenticate,upload.single('file'),async(req,res)=>{if(!req.file)return res.status(400).json({error:'No file uploaded'});const bucket=String(req.body.bucket||'general').replace(/[^a-zA-Z0-9_-]/g,'');const relative=String(req.body.path||req.file.filename).replace(/\\/g,'/');if(req.user.role==='librarian'&&(bucket!=='library-books'||!relative.startsWith(`${req.user.id}/`)||!req.file.mimetype.startsWith('image/')))return res.status(403).json({error:'Librarians can upload book cover images only.'});if(bucket==='academic-assignment-files'){const allowedRoles=['student','staff','hod','campus_admin','super_admin'];const expectedFolder=req.user.role==='student'?'answers':'questions';if(!allowedRoles.includes(req.user.role)||!relative.startsWith(`${req.user.id}/${expectedFolder}/`))return res.status(403).json({error:'Upload assignment files only to your own assignment folder.'});}if(!relative||relative.split('/').some(part=>!part||part==='.'||part==='..'))return res.status(400).json({error:'Invalid upload path'});const destination=path.resolve(uploadDir,bucket,relative);if(!destination.startsWith(path.resolve(uploadDir)+path.sep))return res.status(400).json({error:'Invalid upload path'});fs.mkdirSync(path.dirname(destination),{recursive:true});fs.renameSync(req.file.path,destination);const filePath=`${bucket}/${relative}`;res.status(201).json({data:{path:relative,fullPath:filePath,size:req.file.size,mimetype:req.file.mimetype}});});
app.get('/api/uploads/signed-url',authenticate,async(req,res)=>{
 try{
  const bucket=String(req.query.bucket||'');const relative=String(req.query.path||'').replace(/\\/g,'/');
  if(bucket==='library-books'){
    if(relative.split('/').some(part=>!part||part==='.'||part==='..'))return res.status(400).json({error:'Invalid book cover reference'});
    if(req.user.role==='librarian'&&!relative.startsWith(`${req.user.id}/`))return res.status(403).json({error:'Invalid book cover reference'});
    if(!await modelFor('library_books').exists({image_path:relative,status:{$ne:'inactive'}}))return res.status(404).json({error:'Book cover not found'});
    const expires=Math.floor(Date.now()/1000)+Math.min(600,Math.max(30,Number(req.query.expiresIn)||300));
    const signature=crypto.createHmac('sha256',process.env.JWT_SECRET).update(`${bucket}/${relative}:${expires}:${req.user.id}`).digest('hex');
    const encoded=relative.split('/').map(encodeURIComponent).join('/');
    const signedUrl=`${req.protocol}://${req.get('host')}/uploads/${bucket}/${encoded}?expires=${expires}&uid=${encodeURIComponent(req.user.id)}&sig=${signature}`;
    return res.json({data:{signedUrl,expiresAt:new Date(expires*1000).toISOString()}});
  }
  if(bucket==='academic-assignment-files'){
    if(!relative||relative.split('/').some(part=>!part||part==='.'||part==='..'))return res.status(400).json({error:'Invalid assignment file reference'});
    const Assignment=modelFor('academic_assignments'),Submission=modelFor('academic_assignment_submissions');
    const assignment=await Assignment.findOne({question_paper_path:relative}).lean();
    const submission=assignment?null:await Submission.findOne({'attachments.path':relative}).lean();
    const targetAssignment=assignment|| (submission?await Assignment.findById(submission.assignment_id).lean():null);
    if(!targetAssignment)return res.status(404).json({error:'Assignment file not found'});
    const user=req.user,department=user.department_id||user.academic_department_id;
    const assignedStudent=String(targetAssignment.department_id)===String(user.department_id||user.academic_department_id||'')&&targetAssignment.academic_program===user.academic_program&&targetAssignment.academic_year===user.academic_year&&(targetAssignment.section||'')===(user.section||'');
    const allowed=['super_admin','campus_admin'].includes(user.role)||(user.role==='student'&&(assignment?assignedStudent:submission?.student_id===user.id))||(['staff','hod'].includes(user.role)&&String(targetAssignment.department_id)===String(department||''));
    if(!allowed)return res.status(403).json({error:'You are not allowed to view this assignment file'});
    const expires=Math.floor(Date.now()/1000)+Math.min(600,Math.max(30,Number(req.query.expiresIn)||300));
    const signature=crypto.createHmac('sha256',process.env.JWT_SECRET).update(`${bucket}/${relative}:${expires}:${user.id}`).digest('hex');
    const encoded=relative.split('/').map(encodeURIComponent).join('/');
    const signedUrl=`${req.protocol}://${req.get('host')}/uploads/${bucket}/${encoded}?expires=${expires}&uid=${encodeURIComponent(user.id)}&sig=${signature}`;
    return res.json({data:{signedUrl,expiresAt:new Date(expires*1000).toISOString()}});
  }
  if(bucket==='canteen-menu'){
    if(!relative||relative.split('/').some(part=>!part||part==='.'||part==='..'))return res.status(400).json({error:'Invalid menu image reference'});
    const imagePath=`canteen-menu/${relative}`;
    const item=await modelFor('canteen_menu_items').findOne({image_url:{$in:[relative,imagePath]},status:'active'}).lean();
    if(!item)return res.status(404).json({error:'Menu image not found'});
    const expires=Math.floor(Date.now()/1000)+Math.min(600,Math.max(30,Number(req.query.expiresIn)||300));
    const signature=crypto.createHmac('sha256',process.env.JWT_SECRET).update(`${bucket}/${relative}:${expires}:${req.user.id}`).digest('hex');
    const encoded=relative.split('/').map(encodeURIComponent).join('/');
    const signedUrl=`${req.protocol}://${req.get('host')}/uploads/${bucket}/${encoded}?expires=${expires}&uid=${encodeURIComponent(req.user.id)}&sig=${signature}`;
    return res.json({data:{signedUrl,expiresAt:new Date(expires*1000).toISOString()}});
  }
  if(bucket!=='complaint-evidence'||!relative||relative.split('/').some(part=>!part||part==='.'||part==='..'))return res.status(400).json({error:'Invalid evidence file reference'});
  const attachment=await modelFor('complaint_attachments').findOne({storage_path:relative}).lean();
  if(!attachment)return res.status(404).json({error:'Evidence attachment not found'});
  const complaint=await modelFor('complaints').findById(attachment.complaint_id).lean();
  if(!complaint)return res.status(404).json({error:'Related complaint not found'});
  const user=req.user, department=user.department_id||user.academic_department_id;
  const allowed=['super_admin','campus_admin'].includes(user.role)||complaint.submitted_by===user.id||(['hod'].includes(user.role)&&String(complaint.department_id||'')===String(department||''))||(['staff','maintenance'].includes(user.role)&&complaint.assigned_to===user.id);
  if(!allowed)return res.status(403).json({error:'You are not allowed to view this evidence'});
  const expires=Math.floor(Date.now()/1000)+Math.min(600,Math.max(30,Number(req.query.expiresIn)||300));
  const signature=crypto.createHmac('sha256',process.env.JWT_SECRET).update(`${bucket}/${relative}:${expires}:${user.id}`).digest('hex');
  const encoded=relative.split('/').map(encodeURIComponent).join('/');
  const signedUrl=`${req.protocol}://${req.get('host')}/uploads/${bucket}/${encoded}?expires=${expires}&uid=${encodeURIComponent(user.id)}&sig=${signature}`;
  res.json({data:{signedUrl,expiresAt:new Date(expires*1000).toISOString()}});
 }catch(error){res.status(400).json({error:error.message||'Unable to create signed evidence URL'});}
});
app.use('/uploads',async(req,res)=>{
 try{
  const relativeUrl=decodeURIComponent(req.path.replace(/^\//,''));const first=relativeUrl.indexOf('/');if(first<1)return res.status(404).end();
  const bucket=relativeUrl.slice(0,first),relative=relativeUrl.slice(first+1),expires=Number(req.query.expires),uid=String(req.query.uid||''),signature=String(req.query.sig||'');
  if(!bucket||!relative||relative.split('/').some(part=>!part||part==='.'||part==='..')||!Number.isFinite(expires)||expires<Date.now()/1000||!uid||!signature)return res.status(403).json({error:'File link is invalid or expired'});
  const expected=crypto.createHmac('sha256',process.env.JWT_SECRET).update(`${bucket}/${relative}:${expires}:${uid}`).digest('hex');
  const actualBuffer=Buffer.from(signature,'hex'),expectedBuffer=Buffer.from(expected,'hex');
  if(actualBuffer.length!==expectedBuffer.length||!crypto.timingSafeEqual(actualBuffer,expectedBuffer))return res.status(403).json({error:'File link is invalid or expired'});
  const destination=path.resolve(uploadDir,bucket,relative);if(!destination.startsWith(path.resolve(uploadDir)+path.sep)||!fs.existsSync(destination))return res.status(404).end();
  res.setHeader('Cache-Control','private, max-age=60');res.sendFile(destination);
 }catch(error){res.status(400).json({error:'Unable to retrieve file'});}
});
app.use((err,_req,res,_next)=>{console.error(err);res.status(err.status||500).json({error:err.message||'Internal server error'});});
if(!process.env.MONGODB_URI)throw new Error('MONGODB_URI is required. Copy .env.example to .env and configure MongoDB.');
if(!process.env.JWT_SECRET||process.env.JWT_SECRET.length<32)throw new Error('JWT_SECRET must be at least 32 characters.');
await mongoose.connect(process.env.MONGODB_URI);
console.log('MongoDB connected');
await seedCanteenOutlets();
console.log('Canteen outlets are ready');
await ensureDemoCanteenStaff();
startLibraryReminderSchedule();
startMentorReminderSchedule();
const bookableHalls = [
  { id: 'demo-hall-auditorium', name: 'Main Auditorium', location: 'Central Campus', capacity: 500, facilities: ['Stage', 'Projector', 'Audio System', 'Wi-Fi'] },
  { id: 'demo-hall-mini-auditorium', name: 'Mini Auditorium in Media Block', location: 'Media Block', capacity: 150, facilities: ['Stage', 'Projector', 'Audio System', 'Air Conditioning'], legacyNames: ['Mini Auditorium'] },
  { id: 'demo-hall-seminar', name: 'Seminar hall 1 in GB Block', location: 'GB Block', capacity: 120, facilities: ['Projector', 'Smart Board', 'Wi-Fi', 'Air Conditioning'], legacyNames: ['GB Block Seminar Hall 1'] },
  { id: 'demo-hall-seminar-two', name: 'Seminar hall 2 in GB Block', location: 'GB Block', capacity: 120, facilities: ['Projector', 'Smart Board', 'Wi-Fi', 'Air Conditioning'] },
  { id: 'demo-hall-conference-room', name: 'Conference room in IT Block', location: 'IT Block', capacity: 40, facilities: ['Projector', 'Wi-Fi', 'Air Conditioning'] },
  { id: 'demo-hall-preview-theatre', name: 'Preview theatre in Media Block', location: 'Media Block', capacity: 100, facilities: ['Projector', 'Audio System', 'Air Conditioning'] },
  { id: 'demo-hall-indoor-stadium', name: 'Indoor Stadium', location: 'Central Campus', capacity: 1000, facilities: ['Stage', 'Audio System', 'Wi-Fi'] },
];
const Hall = modelFor('campus_halls');
for (const { legacyNames = [], ...hall } of bookableHalls) {
  let existing = await Hall.findOne({ name: hall.name }).lean();
  if (!existing && legacyNames.length) existing = await Hall.findOne({ name: { $in: legacyNames } }).lean();
  if (existing) {
    await Hall.updateOne({ _id: existing._id }, { $set: { name: hall.name, is_active: true } });
  } else {
    const now = new Date().toISOString();
    await Hall.updateOne(
      { _id: hall.id },
      { $setOnInsert: { _id: hall.id, name: hall.name, location: hall.location, capacity: hall.capacity, facilities: hall.facilities, availability_status: 'available', is_active: true, created_at: now, updated_at: now } },
      { upsert: true },
    );
  }
}
console.log('Bookable hall list is ready');
app.listen(PORT,()=>console.log(`VaishnavOne API listening on http://localhost:${PORT}`));
