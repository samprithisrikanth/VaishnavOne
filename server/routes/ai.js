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
    const topic=String(req.body.title||req.body.topic||'').trim().slice(0,180), category=String(req.body.category||'').slice(0,60), preferredVenueId=String(req.body.venueId||'').trim();
    if(!topic) return res.status(400).json({error:'Enter an event topic or title.'});
    const preferredDate=String(req.body.eventDate||'').trim(),preferredStart=String(req.body.startTime||'').trim(),preferredEnd=String(req.body.endTime||'').trim(),preferredCapacity=req.body.capacity?Number(req.body.capacity):null;
    if(preferredDate&&!/^\d{4}-\d{2}-\d{2}$/.test(preferredDate))return res.status(400).json({error:'Choose a valid preferred event date.'});
    if(preferredStart&&!/^\d{2}:\d{2}$/.test(preferredStart)||preferredEnd&&!/^\d{2}:\d{2}$/.test(preferredEnd))return res.status(400).json({error:'Choose a valid preferred time.'});
    if(preferredStart&&preferredEnd&&preferredEnd<=preferredStart)return res.status(400).json({error:'End time must be later than start time.'});
    if(preferredCapacity!==null&&(!Number.isInteger(preferredCapacity)||preferredCapacity<1))return res.status(400).json({error:'Enter a valid participant capacity.'});
    const campusDate=()=>{const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const v=Object.fromEntries(parts.map(x=>[x.type,x.value]));return `${v.year}-${v.month}-${v.day}`;};
    const futureDate=()=>{const [y,m,d]=campusDate().split('-').map(Number);return new Date(Date.UTC(y,m-1,d+7)).toISOString().slice(0,10);};
    const activeHalls=await M('campus_halls').find({is_active:{$ne:false}}).select('name location capacity facilities').limit(40).lean();
    if(!activeHalls.length)return res.status(400).json({error:'No active campus venues are configured.'});
    const maxCapacity=Math.max(...activeHalls.map(h=>Number(h.capacity)||0));
    if(preferredCapacity&&preferredCapacity>maxCapacity)return res.status(400).json({error:`No campus venue can accommodate more than ${maxCapacity} participants.`});
    const inputHall=preferredVenueId?activeHalls.find(h=>String(h._id)===preferredVenueId):null;
    if(preferredVenueId&&!inputHall)return res.status(400).json({error:'Selected venue is not active or could not be found.'});
    const result=await generateAI({json:true,system:'You create an event description and clear, practical objectives for a campus event coordinator. Return JSON only with keys title, category, description, objectives (array of 2-5 concise strings), eventDate, startTime, endTime, suggestedDurationHours, suggestedCapacity, registrationType, minTeamSize, maxTeamSize, suggestedHall, suggestedSchedule, announcement. Use the supplied title, date, times, venue, and participant count exactly. Tailor the description and objectives to those event details. Never invent missing logistics or submit the event; all values are suggestions for review.',prompt:`Event name: ${topic}\nPreferred category: ${category||'AI choose'}\nDate: ${preferredDate||'AI choose'}\nStart time: ${preferredStart||'AI choose'}\nEnd time: ${preferredEnd||'AI choose'}\nVenue: ${inputHall?`${inputHall.name}, ${inputHall.location}`:'AI choose from available halls'}\nParticipant count: ${preferredCapacity||'AI choose'}\nAvailable halls: ${JSON.stringify(activeHalls.map(h=>({name:h.name,location:h.location,capacity:h.capacity})))}\nWrite a polished event description and 2-5 objectives.`,maxChars:4200,maxOutputTokens:750});
    const draft=parseJSON(result.content);
    const validCategories=['Technical','Cultural','Sports','Workshop','Seminar','Other'];
    const eventDate=preferredDate||(/^\d{4}-\d{2}-\d{2}$/.test(String(draft.eventDate||''))&&String(draft.eventDate)>=campusDate()?String(draft.eventDate):futureDate());
    let startTime=preferredStart||(/^\d{2}:\d{2}$/.test(String(draft.startTime||''))?String(draft.startTime):'10:00');
    const addTwoHours=time=>{const [h,m]=time.split(':').map(Number),total=h*60+m+120;return `${String(Math.floor(total/60)%24).padStart(2,'0')}:${String(total%60).padStart(2,'0')}`;};
    if(preferredEnd&&!preferredStart&&startTime>=preferredEnd)startTime=preferredEnd>'09:00'?'09:00':'08:00';
    const endTime=preferredEnd||(/^\d{2}:\d{2}$/.test(String(draft.endTime||''))&&String(draft.endTime)>startTime?String(draft.endTime):addTwoHours(startTime));
    const suggestedCapacity=preferredCapacity||Math.min(maxCapacity,Math.max(1,Math.round(Number(draft.suggestedCapacity)||100)));
    const registrationType=draft.registrationType==='team'?'team':'individual';
    const minTeamSize=registrationType==='team'?Math.max(2,Math.min(suggestedCapacity,Math.round(Number(draft.minTeamSize)||2))):1;
    const maxTeamSize=registrationType==='team'?Math.max(minTeamSize,Math.min(suggestedCapacity,Math.round(Number(draft.maxTeamSize)||5))):1;
    if(new Date(`${eventDate}T${startTime}:00+05:30`)<=new Date()||endTime<=startTime)return res.status(400).json({error:'AI suggested a past or invalid schedule. Generate suggestions again.'});
    const capacityHalls=activeHalls.filter(h=>Number(h.capacity)>=suggestedCapacity);
    const [bookings,existingEvents]=await Promise.all([
      M('hall_bookings').find({booking_date:eventDate,status:{$in:['approved','pending']},start_time:{$lt:endTime},end_time:{$gt:startTime}}).select('hall_id').lean(),
      M('events').find({event_date:eventDate,status:{$in:['approved','pending_admin','pending_hod']},start_time:{$lt:endTime},end_time:{$gt:startTime}}).select('venue_id').lean(),
    ]);
    const busyIds=new Set([...bookings.map(x=>String(x.hall_id)),...existingEvents.map(x=>String(x.venue_id))]);
    const availableHalls=capacityHalls.filter(h=>!busyIds.has(String(h._id))).map(h=>({id:String(h._id),name:h.name,location:h.location,capacity:h.capacity,facilities:h.facilities||[]}));
    const suggested=(inputHall&&availableHalls.find(h=>h.id===String(inputHall._id)))||availableHalls.find(h=>h.name===draft.suggestedHall)||availableHalls.sort((a,b)=>a.capacity-b.capacity)[0]||null;
    res.json({data:{title:String(draft.title||topic).slice(0,150),category:validCategories.includes(draft.category)?draft.category:(validCategories.includes(category)?category:'Other'),description:String(draft.description||'').slice(0,3000),objectives:Array.isArray(draft.objectives)?draft.objectives.map(x=>String(x).trim()).filter(Boolean).slice(0,8):[],eventDate,startTime,endTime,suggestedDurationHours:Number(draft.suggestedDurationHours)||2,suggestedCapacity,registrationType,minTeamSize,maxTeamSize,suggestedHall:suggested?.name||null,suggestedVenueId:suggested?.id||null,suggestedSchedule:draft.suggestedSchedule||`${eventDate}, ${startTime}–${endTime}`,announcement:draft.announcement||'',availableHalls,provider:result.provider,requiresApproval:true}});
  } catch(e){ if(e instanceof SyntaxError) return res.status(502).json({error:'AI returned an invalid event draft. Please retry.'}); next(e); }
});

router.post('/event/smart-content', roles('event_coordinator'), async(req,res,next)=>{
  try {
    const eventName=String(req.body.eventName||'').trim().slice(0,180);
    const eventDate=String(req.body.eventDate||'').trim();
    const startTime=String(req.body.startTime||'').trim();
    const endTime=String(req.body.endTime||'').trim();
    const venueId=String(req.body.venueId||'').trim();
    const participants=Number(req.body.participants);
    if(!eventName||!venueId||!eventDate||!startTime||!endTime||!Number.isInteger(participants)||participants<1)return res.status(400).json({error:'Enter the event name, date, start and end time, venue, and participant count.'});
    if(!/^\d{4}-\d{2}-\d{2}$/.test(eventDate)||!/^\d{2}:\d{2}$/.test(startTime)||!/^\d{2}:\d{2}$/.test(endTime)||endTime<=startTime)return res.status(400).json({error:'Enter a valid event date and time range.'});
    const venueRecord=await M('campus_halls').findOne({_id:venueId,is_active:{$ne:false}}).select('name location capacity').lean();
    if(!venueRecord)return res.status(400).json({error:'Select an active campus venue.'});
    if(participants>Number(venueRecord.capacity))return res.status(400).json({error:`This venue supports up to ${venueRecord.capacity} participants.`});
    const venue=[venueRecord.name,venueRecord.location].filter(Boolean).join(', ');
    const result=await generateAI({json:true,system:'You are a campus event communications writer. Create ready-to-share event copy from the exact logistics supplied. Return JSON only with keys description (a polished, engaging paragraph), objectives (array of 3-5 concise outcomes), category (one of Technical, Cultural, Sports, Workshop, Seminar, Other), and tagline (short promotional phrase). Preserve the exact event name, date, time, venue, and participant count in your copy where natural. Do not invent additional details such as registration links, fees, speakers, or contact information.',prompt:`Event name: ${eventName}\nDate: ${eventDate}\nStart time: ${startTime}\nEnd time: ${endTime}\nVenue: ${venue}\nExpected participants: ${participants}\nWrite polished event information and clear objectives.`,maxChars:2400,maxOutputTokens:450});
    const content=parseJSON(result.content);
    const allowedCategories=['Technical','Cultural','Sports','Workshop','Seminar','Other'];
    const objectives=Array.isArray(content.objectives)?content.objectives.map(x=>String(x).trim()).filter(Boolean).slice(0,5):[];
    if(!String(content.description||'').trim()||!objectives.length)return res.status(502).json({error:'AI could not create complete event content. Please try again.'});
    res.json({data:{eventName,eventDate,startTime,endTime,venue,participants,description:String(content.description).trim().slice(0,3000),objectives,category:allowedCategories.includes(content.category)?content.category:'Other',tagline:String(content.tagline||'').trim().slice(0,160),provider:result.provider}});
  }catch(e){if(e instanceof SyntaxError)return res.status(502).json({error:'AI returned invalid event content. Please retry.'});next(e);}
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
