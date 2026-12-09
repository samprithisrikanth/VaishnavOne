import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { modelFor } from '../models/Record.js';
import User from '../models/User.js';
import { generateAI } from '../services/aiAssistant.js';
const router = Router();
const M = modelFor;
const roles = (...allowed) => (req,res,next) => allowed.includes(req.user.role) ? next() : res.status(403).json({ error: 'You do not have permission to use this AI feature.' });
const parseJSON = (text) => { const cleaned = String(text).replace(/^```(?:json)?\s*/i,'').replace(/\s*```$/,''); return JSON.parse(cleaned); };

router.post('/complaint/analyze', async (req,res,next) => {
  try {
    const title=String(req.body.title||'').trim().slice(0,180), description=String(req.body.description||'').trim().slice(0,900);
    if(!title && !description) return res.status(400).json({error:'Enter a complaint title or description.'});
    const dept=req.user.department_id||req.user.academic_department_id;const scope=['super_admin','campus_admin'].includes(req.user.role)?{}:req.user.role==='hod'?{$or:[{department_id:dept},{academic_department_id:dept}]}:req.user.role==='maintenance'?{assigned_to:req.user.id}:req.user.role==='staff'?{department_id:dept}:{submitted_by:req.user.id};
    const rows=await M('complaints').find({status:{$nin:['Resolved','rejected']},...scope}).select('category priority location').limit(100).lean();
    const existingCounts=rows.reduce((o,x)=>{const k=String(x.category||'Other');o[k]=(o[k]||0)+1;return o;},{});
    const result=await generateAI({json:true,system:'You classify campus maintenance complaints. Return JSON only with keys category, priority, department, summary, keywords (array), similarCount (number), priorityReason. Allowed priorities: Low, Medium, High, Urgent. Categories should be short and practical. Never claim certainty. Recommend department by issue type.',prompt:`Complaint title: ${title}\nDescription: ${description}\nExisting open complaint counts by category (role-scoped): ${JSON.stringify(existingCounts)}\nReturn suggestions only; a human must review.`,maxChars:2400,maxOutputTokens:320});
    const data=parseJSON(result.content);
    const similar=rows.filter(x=>(x.category||'').toLowerCase()==String(data.category||'').toLowerCase() || (x.location&&req.body.location&&x.location.toLowerCase()===String(req.body.location).toLowerCase()));
    res.json({data:{...data,similarCount:Math.max(Number(data.similarCount)||0,similar.length),provider:result.provider,requiresHumanReview:true}});
  } catch(e){ if(e instanceof SyntaxError) return res.status(502).json({error:'AI returned an invalid analysis. Please retry.'}); next(e); }
});


router.post('/complaint/create', async(req,res,next)=>{
 try {
  if(!['student','staff'].includes(req.user.role))return res.status(403).json({error:'Only students and staff can submit complaints.'});
  const {title,description,location,category,priority,summary,priorityReason,attachments=[]}=req.body||{};
  const departmentId=req.user.department_id||req.user.academic_department_id;
  if(!departmentId)return res.status(400).json({error:'Your account is not assigned to a department. Contact the Super Admin before submitting a complaint.'});
  if(!String(title||'').trim()||!String(description||'').trim())return res.status(400).json({error:'Complaint title and description are required.'});
  if(!Array.isArray(attachments)||attachments.length>5)return res.status(400).json({error:'Attach up to five evidence files.'});
  const uploadRoot=path.resolve(process.env.UPLOAD_DIR||'uploads','complaint-evidence');
  const verifiedAttachments=attachments.map((file)=>{
    const storagePath=String(file.storage_path||'').replace(/\\/g,'/');
    if(!storagePath||storagePath.includes('..')||path.isAbsolute(storagePath))throw Object.assign(new Error('An evidence attachment path is invalid.'),{status:400});
    const diskPath=path.resolve(uploadRoot,storagePath);
    if(!diskPath.startsWith(uploadRoot+path.sep)||!fs.existsSync(diskPath))throw Object.assign(new Error('An evidence file is missing. Upload it again before submitting.'),{status:400});
    return {complaint_id:null,file_name:String(file.file_name||'evidence').slice(0,180),storage_path:storagePath,mime_type:String(file.mime_type||'application/octet-stream').slice(0,100),size_bytes:fs.statSync(diskPath).size,uploaded_by:req.user.id};
  });
  const now=new Date().toISOString();
  const code=`CMP-${Date.now().toString().slice(-8)}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
  const normalizedPriority=['Low','Medium','High','Urgent'].includes(priority)?priority:'Medium';
  const complaint=await M('complaints').create({
   code,title:String(title).trim().slice(0,180),description:String(description).trim().slice(0,2000),
   location:String(location||'').trim().slice(0,180),category:String(category||'Other').slice(0,80),priority:normalizedPriority,ai_priority:normalizedPriority,
   ai_summary:String(summary||'').slice(0,500)||null,ai_priority_reason:String(priorityReason||'').slice(0,500)||null,
   status:'Pending',submitted_by:req.user.id,department_id:departmentId,academic_department_id:req.user.academic_department_id||departmentId,
   submitted_date:now,created_at:now,updated_at:now,has_image:verifiedAttachments.length>0,upvotes:0,
   complaint_history:[{id:crypto.randomUUID(),created_at:now,actor_id:req.user.id,action:'AI-assisted complaint submitted',remark:'Awaiting HOD review'}]
  });
  if(verifiedAttachments.length)await M('complaint_attachments').insertMany(verifiedAttachments.map(f=>({...f,complaint_id:String(complaint._id),created_at:now})));
  const hods=await User.find({role:'hod',is_active:true,$or:[{department_id:departmentId},{academic_department_id:departmentId}]}).select('_id').lean();
  const admins=await User.find({role:{$in:['campus_admin','super_admin']},is_active:true}).select('_id').lean();
  const recipients=[...hods,...admins];
  if(recipients.length)await M('event_notifications').insertMany(recipients.map(x=>({user_id:String(x._id),title:'New AI-assisted complaint awaiting review',message:`${complaint.code}: ${complaint.title} needs department review and assignment.`,is_read:false,created_at:now})));
  res.status(201).json({data:{id:String(complaint._id),code:complaint.code,status:complaint.status}});
 }catch(e){next(e);}
});
router.post('/event/create', roles('super_admin','campus_admin','hod','staff','event_coordinator'), async(req,res,next)=>{
 try{
  const b=req.body||{}, title=String(b.title||'').trim(), date=String(b.eventDate||''), start=String(b.startTime||''), end=String(b.endTime||''), capacity=Number(b.capacity||0);
  const departmentId=req.user.department_id||req.user.academic_department_id||b.departmentId||null;
  if(!title||!date||!start||!end||end<=start||!Number.isInteger(capacity)||capacity<1)return res.status(400).json({error:'Complete the event title, date, time and capacity.'});
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(start)||!/^\d{2}:\d{2}$/.test(end))return res.status(400).json({error:'Enter a valid event date and time.'});
  if(new Date(`${date}T${start}:00+05:30`)<=new Date())return res.status(400).json({error:'Event must be scheduled in the future (India time).'});
  if(['hod','staff','event_coordinator'].includes(req.user.role)&&!departmentId)return res.status(400).json({error:'Assign this account to a department before creating an event.'});
  const hallId=String(b.venueId||'');
  if(!hallId)return res.status(400).json({error:'Select a suitable hall before submitting the event.'});
  const hall=await M('campus_halls').findById(hallId);
  if(!hall||hall.is_active===false||capacity>Number(hall.capacity))return res.status(400).json({error:'Selected hall is unavailable or too small.'});
  const bookingConflict=await M('hall_bookings').findOne({hall_id:hallId,booking_date:date,status:{$in:['approved','pending']},start_time:{$lt:end},end_time:{$gt:start}});
  const eventConflict=await M('events').findOne({venue_id:hallId,event_date:date,status:{$in:['approved','pending_admin','pending_hod']},start_time:{$lt:end},end_time:{$gt:start}});
  if(bookingConflict||eventConflict)return res.status(409).json({error:'The selected hall has a time conflict. Choose another hall or time.'});
  const now=new Date().toISOString(), createdByHod=req.user.role==='hod';
  const requiresHodReview=['staff','event_coordinator'].includes(req.user.role);
  const status=requiresHodReview?'pending_hod':'pending_admin';
  const event=await M('events').create({title,category:String(b.category||'Other'),description:String(b.description||'').slice(0,3000),objectives:Array.isArray(b.objectives)?b.objectives.slice(0,8):[],event_date:date,start_time:start,end_time:end,venue_id:hallId,capacity,registration_type:'individual',min_team_size:1,max_team_size:1,created_by:req.user.id,department_id:departmentId,status,approval_status:'pending',hod_approval_status:requiresHodReview?'pending':'approved',campus_approval_status:'pending',published:false,created_at:now,updated_at:now});
  const reviewers=requiresHodReview?await User.find({role:'hod',is_active:true,department_id:departmentId}).select('_id').lean():await User.find({role:{$in:['campus_admin','super_admin']},is_active:true}).select('_id').lean();
  if(reviewers.length)await M('event_notifications').insertMany(reviewers.map(x=>({event_id:String(event._id),user_id:String(x._id),title:requiresHodReview?'AI event awaiting HOD review':'AI event awaiting Campus Admin approval',message:`${title} requires your review.`,is_read:false,created_at:now})));
  await M('event_notifications').create({event_id:String(event._id),user_id:req.user.id,title:'Event proposal submitted',message:`${title} has been submitted for ${requiresHodReview?'HOD':'Campus Admin'} approval.`,is_read:false,created_at:now});
  res.status(201).json({data:{id:String(event._id),status:event.status,title:event.title}});
 }catch(e){next(e);}
});

router.post('/event/draft', roles('super_admin','campus_admin','hod','staff','event_coordinator'), async(req,res,next)=>{
  try {
    const topic=String(req.body.topic||'').trim().slice(0,180), category=String(req.body.category||'').slice(0,60), date=String(req.body.eventDate||''), start=String(req.body.startTime||''), end=String(req.body.endTime||''), capacity=Number(req.body.capacity||0);
    if(!topic) return res.status(400).json({error:'Enter an event topic or title.'});
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(start)||!/^\d{2}:\d{2}$/.test(end)||end<=start||!Number.isInteger(capacity)||capacity<1) return res.status(400).json({error:'Choose a valid future date, time range and participant capacity.'});
    if(new Date(`${date}T${start}:00+05:30`)<=new Date()) return res.status(400).json({error:'Event date and start time must be in the future.'});
    const halls=await M('campus_halls').find({is_active:{$ne:false},capacity:{$gte:capacity}}).select('name location capacity facilities').limit(20).lean();
    const bookings=await M('hall_bookings').find({booking_date:date,status:{$in:['approved','pending']},start_time:{$lt:end},end_time:{$gt:start}}).select('hall_id status start_time end_time').lean();
    const existingEvents=await M('events').find({event_date:date,status:{$in:['approved','pending_admin','pending_hod']},start_time:{$lt:end},end_time:{$gt:start}}).select('venue_id').lean();
    const busyIds=new Set([...bookings.map(x=>String(x.hall_id)),...existingEvents.map(x=>String(x.venue_id))]);
    const availableHalls=halls.filter(h=>!busyIds.has(String(h._id))).map(h=>({id:String(h._id),name:h.name,location:h.location,capacity:h.capacity,facilities:h.facilities||[]}));
    const result=await generateAI({json:true,system:'You help campus event coordinators draft event proposals. Return JSON only with title, description, objectives (array), suggestedDurationHours (number), suggestedCapacity (number), suggestedHall (exact hall name from availableHalls or null), suggestedSchedule (short string), announcement. Only recommend one of the supplied availableHalls. If none fit, use null. Human approval is mandatory.',prompt:`Topic: ${topic}\nCategory: ${category}\nRequested date/time: ${date} ${start}-${end}\nExpected capacity: ${capacity}\nAvailable halls for this exact slot and capacity: ${JSON.stringify(availableHalls)}\nCreate a concise event proposal.`,maxChars:2500,maxOutputTokens:420});
    const draft=parseJSON(result.content);if(!availableHalls.some(h=>h.name===draft.suggestedHall))draft.suggestedHall=null;
    res.json({data:{...draft,eventDate:date,startTime:start,endTime:end,suggestedCapacity:capacity,availableHalls,provider:result.provider,requiresApproval:true}});
  } catch(e){ if(e instanceof SyntaxError) return res.status(502).json({error:'AI returned an invalid event draft. Please retry.'}); next(e); }
});

router.get('/insights', roles('super_admin','campus_admin','hod'), async(req,res,next)=>{
  try {
    const dept=req.user.department_id||req.user.academic_department_id;const scope=req.user.role==='hod'?{$or:[{department_id:dept},{academic_department_id:dept}]}:{};
    const complaintFilter=req.user.role==='hod'?{$or:[{department_id:dept},{academic_department_id:dept}]}:{};
    const bookingUsers=req.user.role==='hod'?await User.find({$or:[{department_id:dept},{academic_department_id:dept}]}).select('_id').lean():[];
    const bookingFilter=req.user.role==='hod'?{requested_by:{$in:bookingUsers.map(x=>String(x._id))}}:{};
    const eventFilter=req.user.role==='hod'?{$or:[{department_id:dept},{academic_department_id:dept}]}:{};
    const [complaints,events,bookings,latecomers]=await Promise.all([
      M('complaints').find(complaintFilter).select('category priority status department_id created_at').limit(500).lean(),
      M('events').find(eventFilter).select('title status event_date department_id').limit(200).lean(),
      M('hall_bookings').find(bookingFilter).select('status booking_date hall_id').limit(200).lean(),
      M('latecomer_records').find(scope).select('student_id department_id arrival_at').limit(500).lean(),
    ]);
    const count=(arr,field)=>arr.reduce((o,x)=>{const k=String(x[field]||'Unknown');o[k]=(o[k]||0)+1;return o;},{});
    const summary={generatedAt:new Date().toISOString(),scope:req.user.role==='hod'?'department':'campus',complaints:{total:complaints.length,status:count(complaints,'status'),priority:count(complaints,'priority'),category:count(complaints,'category')},events:{total:events.length,status:count(events,'status')},hallBookings:{total:bookings.length,status:count(bookings,'status')},latecomers:{total:latecomers.length,repeatStudentCount:Object.values(latecomers.reduce((o,x)=>{o[x.student_id]=(o[x.student_id]||0)+1;return o;},{})).filter(n=>n>1).length}};
    const result=await generateAI({system:'You are an institutional operations analyst. Summarize only supplied aggregate metrics. Do not invent causes, percentages or trends not supported by the data. Return JSON only with executiveSummary, keyFindings (array max 4), recommendedActions (array max 3), dataLimitations.',prompt:JSON.stringify(summary),json:true,maxChars:1800,maxOutputTokens:320});
    res.json({data:{metrics:summary,insights:parseJSON(result.content),provider:result.provider}});
  } catch(e){if(e instanceof SyntaxError)return res.status(502).json({error:'AI returned invalid insights. Please retry.'});next(e);}
});

export default router;
