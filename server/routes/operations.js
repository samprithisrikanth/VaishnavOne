import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';
import { allow } from '../middleware/auth.js';
import { generateAI } from '../services/aiAssistant.js';
const router=Router();
const M=modelFor;
const get=async(c,f)=>M(c).findOne(f);
const safe=doc=>{if(!doc)return null;const x=doc.toObject?doc.toObject():{...doc};x.id=String(x._id);delete x._id;delete x.__v;delete x.qr_token_hash;delete x.attendance_token_hash;delete x.password_hash;return x;};
async function newTeamJoinCode(){let code;do{code=crypto.randomBytes(4).toString('hex').toUpperCase();}while(await M('event_team_members').exists({join_code:code}));return code;}
async function teamView(team,registrationId=null){const memberIds=(team.member_ids||[]).map(String);const users=await User.find({_id:{$in:memberIds}}).lean();return {id:String(team._id),event_id:team.event_id,team_name:team.team_name,join_code:team.join_code,created_by:team.created_by||team.leader_id,created_at:team.created_at,member_count:memberIds.length,registration_id:registrationId,members:memberIds.map(id=>({student_id:id,student_name:users.find(x=>String(x._id)===id)?.full_name||'Student',is_leader:id===String(team.leader_id||team.created_by),joined_at:team.created_at}))};}
async function rpc(name,p,u){
 const now=new Date().toISOString();
 switch(name){
 case'create_gate_pass_request':{
  if(u.role!=='student')throw Object.assign(new Error('Only students can request a gate pass'),{status:403});
  const departure=new Date(p.p_departure_at),expected=new Date(p.p_expected_return_at);
  if(!p.p_reason?.trim()||!p.p_destination?.trim()||!Number.isFinite(departure.getTime())||!Number.isFinite(expected.getTime())||departure<=new Date()||expected<=departure)throw Error('Provide a reason, destination and valid future departure/return times.');
  const departmentId=u.department_id||u.academic_department_id||null;
  if(!departmentId)throw Error('Your account is not assigned to a department. Contact the Super Admin before requesting a gate pass.');
  const doc=await M('gate_pass_requests').create({
   student_id:u.id,department_id:departmentId,reason:p.p_reason.trim(),destination:p.p_destination.trim(),
   departure_at:departure.toISOString(),expected_return_at:expected.toISOString(),status:'pending',
   reviewed_by:null,reviewed_at:null,review_comment:'',entry_verified_at:null,exit_verified_at:null,return_verified_at:null,
   qr_token_hash:null,qr_token_expires_at:null,created_at:now,updated_at:now
  });
  const reviewers=await User.find({role:{$in:['hod','campus_admin','super_admin']},is_active:true,...(departmentId?{$or:[{department_id:departmentId},{academic_department_id:departmentId}]}:{})}).select('_id').lean();
  if(reviewers.length)await M('event_notifications').insertMany(reviewers.map(x=>({user_id:String(x._id),title:'New gate pass request',message:`A student submitted a gate pass request for ${doc.destination}.`,is_read:false,created_at:now})));
  return safe(doc);
 }
 case'create_campus_event':{
  if(!['super_admin','campus_admin','hod','staff','event_coordinator'].includes(u.role))throw Object.assign(new Error('Not authorized to create events'),{status:403});
  const title=String(p.p_title||'').trim(),date=String(p.p_event_date||''),start=String(p.p_start_time||''),end=String(p.p_end_time||'');
  const capacity=Number(p.p_capacity||0),departmentId=u.department_id||u.academic_department_id||p.p_department_id||null;
  const registrationType=String(p.p_registration_type||'individual');
  const minTeamSize=registrationType==='team'?Number(p.p_min_team_size):1;
  const maxTeamSize=registrationType==='team'?Number(p.p_max_team_size):1;
  if(!title||!date||!start||!end||end<=start||!Number.isInteger(capacity)||capacity<1)throw Error('Enter an event title, valid date/time and participant capacity.');
  if(!['individual','team'].includes(registrationType))throw Error('Choose individual or team registration.');
  if(registrationType==='team'&&(!Number.isInteger(minTeamSize)||!Number.isInteger(maxTeamSize)||minTeamSize<2||maxTeamSize<minTeamSize||maxTeamSize>capacity))throw Error('Enter valid team size limits within the event capacity.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(start)||!/^\d{2}:\d{2}$/.test(end))throw Error('Use a valid event date and time.');
  const startsAt=new Date(`${date}T${start}:00+05:30`);
  if(Number.isNaN(startsAt.getTime())||startsAt<=new Date())throw Error('Event date and time must be in the future (India time).');
  if(['hod','staff','event_coordinator'].includes(u.role)&&!departmentId)throw Error('Assign this account to a department before creating a departmental event.');
  const hall=await M('campus_halls').findById(p.p_venue_id);
  if(!hall||hall.is_active===false)throw Error('Select an active campus venue.');
  if(capacity>Number(hall.capacity))throw Error(`The selected hall capacity is ${hall.capacity}.`);
  const bookingConflict=await M('hall_bookings').findOne({hall_id:String(hall._id),booking_date:date,status:{$in:['approved','pending']},start_time:{$lt:end},end_time:{$gt:start}});
  const eventConflict=await M('events').findOne({venue_id:String(hall._id),event_date:date,status:{$in:['approved','pending_hod','pending_admin']},start_time:{$lt:end},end_time:{$gt:start}});
  if(bookingConflict||eventConflict)throw Error('The selected hall has a booking or event conflict for this time slot.');
  const now=new Date().toISOString();
  const createdByHod=u.role==='hod';
  const requiresHodReview=['staff','event_coordinator'].includes(u.role);
  const nextStage=requiresHodReview?'pending_hod':'pending_admin';
  const objectives=Array.isArray(p.p_objectives)?p.p_objectives.map(x=>String(x).trim()).filter(Boolean).slice(0,8):[];
  const doc=await M('events').create({title,category:String(p.p_category||'Other'),description:String(p.p_description||'').trim(),chief_guest:String(p.p_chief_guest||'').trim().slice(0,180),objectives,event_date:date,start_time:start,end_time:end,venue_id:String(hall._id),capacity,registration_type:registrationType,min_team_size:minTeamSize,max_team_size:maxTeamSize,created_by:u.id,department_id:departmentId,status:nextStage,approval_status:'pending',hod_approval_status:requiresHodReview?'pending':'approved',campus_approval_status:'pending',published:false,created_at:now,updated_at:now});
  await M('event_notifications').create({event_id:String(doc._id),user_id:u.id,title:'Event proposal submitted',message:`${doc.title} has been submitted for ${requiresHodReview?'HOD':'Campus Admin'} approval.`,is_read:false,created_at:now});
  const reviewers=requiresHodReview?await User.find({role:'hod',is_active:true,department_id:departmentId}).select('_id').lean():await User.find({role:{$in:['campus_admin','super_admin']},is_active:true}).select('_id').lean();
  if(reviewers.length)await M('event_notifications').insertMany(reviewers.map(x=>({event_id:String(doc._id),user_id:String(x._id),title:requiresHodReview?'Event awaiting HOD review':'Event awaiting campus approval',message:`${doc.title} requires your review.`,is_read:false,created_at:now})));
  return String(doc._id);
 }
 case'review_campus_event':{
  if(!['hod','campus_admin','super_admin'].includes(u.role))throw Object.assign(new Error('Not authorized to review events'),{status:403});
  const eventId=String(p.p_event_id||''),decision=String(p.p_decision||'').toLowerCase();
  if(!['approved','rejected'].includes(decision))throw Error('Decision must be approved or rejected.');
  const e=await M('events').findById(eventId);if(!e)throw Error('Event not found.');
  const stage=e.status;
  let level;
  if(u.role==='hod'){
    if(stage!=='pending_hod')throw Error('This event is not waiting for HOD approval.');
    const dept=u.department_id||u.academic_department_id;
    if(!dept||String(e.department_id)!==String(dept))throw Object.assign(new Error('You can only review events from your department.'),{status:403});
    level='hod';
  }else if(u.role==='campus_admin'){
    if(stage!=='pending_admin'||e.hod_approval_status!=='approved')throw Error('HOD approval must be completed before Campus Admin review.');
    level='campus_admin';
  }else{
    if(stage==='pending_hod')level='hod';
    else if(stage==='pending_admin'&&e.hod_approval_status==='approved')level='campus_admin';
    else throw Error('This event has no pending approval stage.');
  }
  const now=new Date().toISOString();
  await M('event_approvals').create({event_id:eventId,approval_level:level,reviewer_id:u.id,decision,comments:String(p.p_comments||'').trim(),reviewed_at:now,created_at:now});
  if(level==='hod'){
    e.hod_approval_status=decision;
    e.status=decision==='approved'?'pending_admin':'rejected';
    if(decision==='approved'){
      const admins=await User.find({role:{$in:['campus_admin','super_admin']},is_active:true}).select('_id').lean();
      if(admins.length)await M('event_notifications').insertMany(admins.map(a=>({event_id:eventId,user_id:String(a._id),title:'Event awaiting Campus Admin approval',message:`${e.title} passed HOD review and needs final approval.`,is_read:false,created_at:now})));
    }
  }else{
    e.campus_approval_status=decision;
    e.status=decision==='approved'?'approved':'rejected';
    e.approval_status=decision;
    e.published=decision==='approved';
    e.published_at=decision==='approved'?now:null;
    if(decision==='approved'){
      const students=await User.find({role:'student',is_active:true,...(e.department_id?{$or:[{department_id:e.department_id},{academic_department_id:e.department_id}]}:{})}).select('_id').lean();
      if(students.length)await M('event_notifications').insertMany(students.map(st=>({event_id:eventId,user_id:String(st._id),title:'New campus event published',message:`${e.title} is now open for registration.`,is_read:false,created_at:now})));
    }
  }
  e.updated_at=now;await e.save();
  await M('event_notifications').create({event_id:eventId,user_id:e.created_by,title:'Event approval update',message:level==='hod'?(decision==='approved'?'Your event passed HOD review and is awaiting Campus Admin approval.':'Your event was rejected by the HOD.'):(decision==='approved'?'Your event was approved and published.':'Your event was rejected by Campus Admin.'),is_read:false,created_at:now});
  return String(e._id);
 }
 case'register_for_campus_event':{if(u.role!=='student')throw Error('Only students can register');const e=await M('events').findById(p.p_event_id);if(!e||e.status!=='approved')throw Error('Event is not open for registration');if(e.registration_type==='team')throw Error('This event requires team registration');if(await M('event_registrations').exists({event_id:p.p_event_id,student_id:u.id}))throw Error('Already registered');const count=await M('event_registrations').countDocuments({event_id:p.p_event_id,status:'registered'});if(e.capacity&&count>=e.capacity)throw Error('Event is full');const r=await M('event_registrations').create({event_id:p.p_event_id,student_id:u.id,status:'registered',registered_at:now});await M('event_notifications').create({user_id:u.id,event_id:p.p_event_id,title:'Event registration confirmed',message:`Your registration for ${e.title} is confirmed.`,is_read:false,created_at:now});return String(r._id);}
 case'get_event_participants':{if(!['super_admin','campus_admin','hod','staff','event_coordinator'].includes(u.role))throw Error('Not authorized to view participants');const regs=await M('event_registrations').find({event_id:p.p_event_id}).lean();const ids=regs.map(r=>r.student_id);const users=await User.find({_id:{$in:ids}}).lean();return regs.map(r=>({registration_id:String(r._id),student_id:r.student_id,student_name:users.find(x=>String(x._id)===r.student_id)?.full_name||'Student',registration_status:r.attendance_status==='present'?'attended':r.status,registered_at:r.registered_at,team_name:r.team_name||null}));}
 case'get_event_feedback_summary':{if(!['super_admin','campus_admin','hod','staff','event_coordinator'].includes(u.role))throw Error('Not authorized to view feedback');const rows=await M('event_feedback').find({event_id:p.p_event_id}).lean();const avg=rows.length?rows.reduce((s,x)=>s+Number(x.rating||0),0)/rows.length:0;return {total_responses:rows.length,average_rating:Number(avg.toFixed(2)),rating_breakdown:{1:rows.filter(x=>Number(x.rating)===1).length,2:rows.filter(x=>Number(x.rating)===2).length,3:rows.filter(x=>Number(x.rating)===3).length,4:rows.filter(x=>Number(x.rating)===4).length,5:rows.filter(x=>Number(x.rating)===5).length},recent_comments:rows.filter(x=>x.comments).slice(-5).map(x=>x.comments)};}
 case'create_event_team':{
  if(u.role!=='student')throw Object.assign(new Error('Only students can create event teams.'),{status:403});
  const eventId=String(p.p_event_id||''),teamName=String(p.p_team_name||'').trim();
  const e=await M('events').findById(eventId);
  if(!e||e.status!=='approved'||e.registration_type!=='team')throw Error('This event is not open for team registration.');
  if(!teamName||teamName.length>80)throw Error('Enter a team name up to 80 characters.');
  if(await M('event_registrations').exists({event_id:eventId,student_id:u.id,status:'registered'}))throw Error('Already registered for this event.');
  const count=await M('event_registrations').countDocuments({event_id:eventId,status:'registered'});
  if(e.capacity&&count>=e.capacity)throw Error('Event is full.');
  if(await M('event_team_members').exists({event_id:eventId,team_name:teamName}))throw Error('That team name is already in use for this event.');
  const joinCode=await newTeamJoinCode();
  const t=await M('event_team_members').create({event_id:eventId,team_name:teamName,join_code:joinCode,created_by:u.id,leader_id:u.id,member_ids:[u.id],created_at:now});
  const registration=await M('event_registrations').create({event_id:eventId,student_id:u.id,status:'registered',registered_at:now,team_id:String(t._id),team_name:t.team_name});
  await M('event_notifications').create({user_id:u.id,event_id:eventId,title:'Event team created',message:`You created team ${t.team_name} for ${e.title}. Invite code: ${joinCode}`,is_read:false,created_at:now});
  return teamView(t,String(registration._id));
 }
 case'join_event_team':{
  if(u.role!=='student')throw Object.assign(new Error('Only students can join event teams.'),{status:403});
  const eventId=String(p.p_event_id||''),joinCode=String(p.p_team_code||'').trim().toUpperCase();
  if(!eventId||!joinCode)throw Error('Enter the event team invite code.');
  const e=await M('events').findById(eventId);
  if(!e||e.status!=='approved'||e.registration_type!=='team')throw Error('This event is not open for team registration.');
  const t=await M('event_team_members').findOne({event_id:eventId,join_code:joinCode});
  if(!t)throw Error('No team matches that invite code for this event.');
  const ids=(t.member_ids||[]).map(String);
  if(ids.includes(u.id))throw Error('You are already in this team.');
  if(e.max_team_size&&ids.length>=Number(e.max_team_size))throw Error('Team has reached its maximum size.');
  if(await M('event_registrations').exists({event_id:eventId,student_id:u.id,status:'registered'}))throw Error('Already registered for this event.');
  const count=await M('event_registrations').countDocuments({event_id:eventId,status:'registered'});
  if(e.capacity&&count>=e.capacity)throw Error('Event is full.');
  t.member_ids=[...ids,u.id];t.updated_at=now;await t.save();
  const registration=await M('event_registrations').create({event_id:eventId,student_id:u.id,status:'registered',registered_at:now,team_id:String(t._id),team_name:t.team_name});
  await M('event_notifications').create({user_id:u.id,event_id:eventId,title:'Joined event team',message:`You joined ${t.team_name} for ${e.title}.`,is_read:false,created_at:now});
  await M('event_notifications').create({user_id:t.leader_id||t.created_by,event_id:eventId,title:'New team member',message:`A student joined ${t.team_name} for ${e.title}.`,is_read:false,created_at:now});
  return String(registration._id);
 }
 case'get_event_teams':{
  if(u.role!=='student'&&!['super_admin','campus_admin','hod','staff','event_coordinator'].includes(u.role))throw Object.assign(new Error('Not authorized to view teams.'),{status:403});
  const eventId=String(p.p_event_id||''),e=await M('events').findById(eventId);
  if(!e||e.registration_type!=='team')throw Error('Team registration event not found.');
  const teams=await M('event_team_members').find({event_id:eventId}).sort({created_at:1});
  for(const team of teams){if(!team.join_code){team.join_code=await newTeamJoinCode();await team.save();}}
  return Promise.all(teams.map((team)=>teamView(team)));
 }
 case'get_my_event_team':{
  if(u.role!=='student')throw Object.assign(new Error('Only students can view their event team.'),{status:403});
  const eventId=String(p.p_event_id||'');
  const registration=await M('event_registrations').findOne({event_id:eventId,student_id:u.id,status:'registered',team_id:{$exists:true,$ne:null}});
  if(!registration)return null;
  const team=await M('event_team_members').findById(registration.team_id);
  if(!team)return null;
  if(!team.join_code){team.join_code=await newTeamJoinCode();await team.save();}
  return teamView(team,String(registration._id));
 }
 case'assign_complaint_to_staff':{
  if(!['super_admin','campus_admin','hod'].includes(u.role))throw Object.assign(new Error('Not authorized to assign complaints'),{status:403});
  const c=await M('complaints').findById(p.p_complaint_id);if(!c)throw Error('Complaint not found.');
  const departmentId=String(p.p_department_id||c.department_id||'');
  if(!departmentId)throw Error('Complaint has no department. Assign a department before assigning staff.');
  if(c.department_id&&String(c.department_id)!==departmentId)throw Error('Complaint department cannot be changed during assignment.');
  if(u.role==='hod'&&departmentId!==String(u.department_id||u.academic_department_id||''))throw Object.assign(new Error('You can only assign complaints from your department.'),{status:403});
  const staff=await User.findById(p.p_staff_id).lean();
  if(!staff||!['staff','maintenance'].includes(staff.role)||!staff.is_active)throw Error('Select an active Staff or Maintenance account.');
  const staffDepartment=staff.department_id||staff.academic_department_id;
  if(String(staffDepartment||'')!==departmentId)throw Error('Selected staff member does not belong to the complaint department.');
  if(['Resolved','Rejected'].includes(c.status))throw Error('A closed complaint cannot be assigned.');
  const now=new Date().toISOString();
  c.department_id=departmentId;c.assigned_to=String(staff._id);c.status='Assigned';c.updated_at=now;
  c.complaint_history=[...(c.complaint_history||[]),{id:crypto.randomUUID(),created_at:now,actor_id:u.id,action:'Assigned to staff',remark:`Assigned to ${staff.full_name}`,}];
  await c.save();
  await M('event_notifications').insertMany([
   {user_id:String(staff._id),title:'Complaint assigned to you',message:`${c.code||c.title} has been assigned to you.`,is_read:false,created_at:now},
   {user_id:c.submitted_by,title:'Complaint assigned',message:`Your complaint ${c.code||''} has been assigned to ${staff.full_name}.`,is_read:false,created_at:now},
   {user_id:u.id,title:'Complaint assignment completed',message:`${c.code||c.title} was assigned to ${staff.full_name}.`,is_read:false,created_at:now},
  ]);
  return true;
 }
 case'update_staff_complaint':{
  if(!['super_admin','campus_admin','hod','staff','maintenance'].includes(u.role))throw Object.assign(new Error('Not authorized'),{status:403});
  const c=await M('complaints').findById(p.p_complaint_id);if(!c)throw Error('Complaint not found.');
  if(!['super_admin','campus_admin','hod'].includes(u.role)&&c.assigned_to!==u.id)throw Object.assign(new Error('This complaint is not assigned to you.'),{status:403});
  const next=String(p.p_new_status||'');
  const allowed=(c.status==='Assigned'&&next==='In Progress')||(c.status==='In Progress'&&next==='Pending Verification');
  if(!allowed)throw Error(`Invalid complaint transition: ${c.status} → ${next}.`);
  if(next==='Pending Verification'&&!String(p.p_remark||'').trim())throw Error('Add a resolution summary before submitting for verification.');
  const now=new Date().toISOString();c.status=next;c.resolution_summary=String(p.p_remark||'').trim()||c.resolution_summary;c.updated_at=now;
  c.complaint_history=[...(c.complaint_history||[]),{id:crypto.randomUUID(),created_at:now,actor_id:u.id,action:`Status changed to ${next}`,remark:String(p.p_remark||'').trim()}];
  await c.save();
  if(next==='Pending Verification')await M('resolution_verifications').create({complaint_id:String(c._id),submitted_by:c.submitted_by,assigned_to:c.assigned_to,department_id:c.department_id,decision:'pending',resolution_summary:c.resolution_summary,created_at:now});
  await M('event_notifications').create({user_id:c.submitted_by,title:'Complaint status updated',message:`Your complaint ${c.code||''} is now ${next}.`,is_read:false,created_at:now});
  return true;
 }
 case'submit_student_complaint':{
  if(!['student','staff'].includes(u.role))throw Object.assign(new Error('Not authorized to submit complaints'),{status:403});
  const title=String(p.p_title||'').trim(),description=String(p.p_description||'').trim();
  const departmentId=u.department_id||u.academic_department_id;
  if(!title||!description)throw Error('Complaint title and description are required.');
  if(!departmentId)throw Error('Your account is not assigned to a department. Contact the Super Admin before submitting a complaint.');
  const now=new Date().toISOString();
  const c=await M('complaints').create({code:`CMP-${Date.now().toString().slice(-8)}`,title,description,category:p.p_ai_category||p.p_category||'Other',location:String(p.p_location||'').trim(),priority:p.p_ai_priority||p.p_priority||'Medium',ai_summary:p.p_ai_summary||null,ai_priority_reason:p.p_ai_priority_reason||null,status:'Pending',submitted_by:u.id,department_id:departmentId,academic_department_id:u.academic_department_id||departmentId,submitted_date:now,created_at:now,updated_at:now,has_image:false,complaint_history:[{id:crypto.randomUUID(),created_at:now,actor_id:u.id,action:'Complaint submitted',remark:'Awaiting HOD review'}],upvotes:0});
  const reviewers=await User.find({role:'hod',is_active:true,$or:[{department_id:departmentId},{academic_department_id:departmentId}]}).select('_id').lean();
  const admins=await User.find({role:{$in:['campus_admin','super_admin']},is_active:true}).select('_id').lean();
  const recipients=[...reviewers,...admins];
  if(recipients.length)await M('event_notifications').insertMany(recipients.map(x=>({user_id:String(x._id),title:'New complaint awaiting review',message:`${c.code}: ${c.title} needs department review and assignment.`,is_read:false,created_at:now})));
  return safe(c);
 }
 case'review_student_complaint':{if(!['super_admin','campus_admin','hod'].includes(u.role))throw Error('Not authorized');const c=await M('complaints').findById(p.p_complaint_id);if(!c)throw Error('Complaint not found');if(u.role==='hod'&&(u.department_id||u.academic_department_id)&&c.department_id!==(u.department_id||u.academic_department_id))throw Error('Department access denied');c.status=String(p.p_decision).toLowerCase()==='verified'?'Verified':'Rejected';c.review_remark=p.p_remark||null;c.updated_at=now;await c.save();await M('event_notifications').create({user_id:c.submitted_by,title:'Complaint review update',message:`Your complaint ${c.code||''} was ${c.status.toLowerCase()}.`,is_read:false,created_at:now});return true;}
 case'review_complaint_group':{if(!['super_admin','campus_admin','hod'].includes(u.role))throw Error('Not authorized');const rows=await M('complaints').find({similarity_group:p.p_group_id});for(const c of rows){c.similarity_status=p.p_decision;c.updated_at=now;await c.save();}return rows.length;}
 case'review_resolution_verification':{
  const verification=await M('resolution_verifications').findById(p.p_verification_id);if(!verification)throw Error('Verification not found.');
  if(!['verified','rejected'].includes(String(p.p_decision||'').toLowerCase()))throw Error('Decision must be verified or rejected.');
  const complaint=await M('complaints').findById(verification.complaint_id);if(!complaint)throw Error('Complaint not found.');
  if(complaint.status!=='Pending Verification')throw Error(complaint.status==='Resolved'?'This complaint is already resolved.':'This complaint is no longer awaiting resolution review.');
  const isReviewer=['super_admin','campus_admin'].includes(u.role)||(u.role==='hod'&&String(complaint.department_id)===String(u.department_id||u.academic_department_id||''));
  const isOwner=u.role==='student'&&complaint.submitted_by===u.id;
  if(!isReviewer&&!isOwner)throw Object.assign(new Error('You are not authorized to verify this resolution.'),{status:403});
  if(verification.decision!=='pending')throw Error('This resolution has already been reviewed.');
  const now=new Date().toISOString(),decision=String(p.p_decision).toLowerCase();
  verification.decision=decision;verification.verification_remark=String(p.p_remark||'').trim();verification.verified_by=u.id;verification.verified_at=now;await verification.save();
  complaint.status=decision==='verified'?'Resolved':'In Progress';complaint.resolved_at=decision==='verified'?now:null;complaint.updated_at=now;
  complaint.complaint_history=[...(complaint.complaint_history||[]),{id:crypto.randomUUID(),created_at:now,actor_id:u.id,action:decision==='verified'?'Resolution verified; complaint resolved':'Resolution rejected; work can continue',remark:String(p.p_remark||'').trim()}];
  await complaint.save();
  const message=decision==='verified'?`Your complaint ${complaint.code||''} has been resolved.`:`The proposed resolution for ${complaint.code||''} was not accepted. The complaint is back in progress.`;
  await M('event_notifications').create({user_id:complaint.submitted_by,title:'Complaint resolution update',message,is_read:false,created_at:now});
  if(complaint.assigned_to)await M('event_notifications').create({user_id:complaint.assigned_to,title:'Resolution review completed',message,is_read:false,created_at:now});
  return true;
 }
 case'review_representation':{if(!['super_admin','campus_admin','hod'].includes(u.role))throw Error('Not authorized');const a=await M('representation_approvals').findById(p.p_approval_id);if(!a)throw Error('Approval not found');a.status=p.p_decision;a.remarks=p.p_remarks||null;a.reviewed_by=u.id;a.reviewed_at=now;await a.save();return {success:true,approval:safe(a)};}
 case'record_representation_dispatch':{if(!['super_admin','campus_admin','hod','staff'].includes(u.role))throw Error('Not authorized');const d=await M('representation_dispatches').create({approval_id:p.p_approval_id,recipient_name:p.p_recipient_name,recipient_role:p.p_recipient_role,recipient_email:p.p_recipient_email,submission_method:p.p_submission_method,reference_number:p.p_reference_number,submission_note:p.p_submission_note||null,dispatched_by:u.id,submitted_at:now,dispatched_at:now});return {success:true,dispatch:safe(d)};}
 case'record_authority_response':{if(!['super_admin','campus_admin','hod','staff'].includes(u.role))throw Error('Not authorized');const r=await M('authority_responses').create({dispatch_id:p.p_dispatch_id,authority_name:p.p_authority_name,response_type:p.p_response_type,response_summary:p.p_response_summary,authority_reference:p.p_authority_reference,action_taken:p.p_action_taken||null,follow_up_required:!!p.p_follow_up_required,next_follow_up_at:p.p_next_follow_up_at||null,response_date:now,recorded_by:u.id,created_at:now});return {success:true,response:safe(r)};}
 default:throw Object.assign(new Error(`Operation ${name} is not implemented`),{status:501});
 }
}
router.post('/rpc/:name',async(req,res)=>{try{const data=await rpc(req.params.name,req.body||{},req.user);res.json({data});}catch(e){res.status(e.status||400).json({error:e.message});}});
router.post('/functions/:name',async(req,res)=>{try{const b=req.body||{};let data;
switch(req.params.name){
case'create-staff':case'create-event-account':{if(!['super_admin','campus_admin'].includes(req.user.role))throw Error('Admin access required');const role=b.role||(req.params.name==='create-staff'?'staff':'event_coordinator');const email=b.email?.toLowerCase().trim();if(!email||!b.password)throw Error('Email and password required');if(!['super_admin','campus_admin','hod','staff','student','security','maintenance','event_coordinator','apollo_caretaker','librarian'].includes(role))throw Error('Invalid user role');if(role==='apollo_caretaker'&&req.user.role!=='super_admin')throw Error('Only a Super Admin can create an Apollo Caretaker account.');if(role==='librarian'&&req.user.role!=='super_admin')throw Error('Only a Super Admin can create a Librarian account.');if(String(b.password).length<8)throw Error('Password must contain at least 8 characters');if(req.user.role==='campus_admin'&&role==='super_admin')throw Error('Campus administrators cannot create super admins');const departmentId=b.department_id||b.departmentId||b.academic_department_id||b.academicDepartmentId||null;if(['hod','staff','student','maintenance','event_coordinator'].includes(role)&&!departmentId)throw Error('A department is required for this role');if(departmentId&&!await M('departments').exists({_id:departmentId,is_active:{$ne:false}}))throw Error('Selected department does not exist or is inactive');const u=await User.create({full_name:b.full_name||b.name||email.split('@')[0],email,password_hash:await bcrypt.hash(b.password,12),role,department_id:departmentId,academic_department_id:departmentId,register_number:b.register_number||null,academic_year:b.academic_year||null,section:b.section||null});data={success:true,user:{id:String(u._id),email:u.email,role:u.role}};break;}
case'review-gate-pass':{if(!['super_admin','campus_admin','hod'].includes(req.user.role))throw Error('Not authorized');if(!['approved','rejected'].includes(b.decision))throw Error('Decision must be approved or rejected');const r=await M('gate_pass_requests').findById(b.requestId);if(!r)throw Error('Gate pass not found');if(r.status!=='pending')throw Error('Only pending gate passes can be reviewed');if(req.user.role==='hod'&&String(r.department_id)!==String(req.user.department_id||req.user.academic_department_id||''))throw Error('Department access denied');if(b.decision==='rejected'&&!String(b.reviewComment||'').trim())throw Error('A rejection reason is required');r.status=b.decision;r.reviewed_by=req.user.id;r.reviewed_at=new Date().toISOString();r.review_comment=b.reviewComment||'';let qr=null;if(b.decision==='approved'){const token=crypto.randomBytes(32).toString('hex');r.qr_token_hash=crypto.createHash('sha256').update(token).digest('hex');r.qr_token_expires_at=new Date(Date.now()+7*86400000).toISOString();qr={requestId:String(r._id),token,expiresAt:r.qr_token_expires_at};}await r.save();await M('event_notifications').create({user_id:r.student_id,title:'Gate pass review update',message:`Your gate pass request was ${r.status}.`,is_read:false,created_at:new Date().toISOString()});data={success:true,request:safe(r),qr};break;}
case'issue-gate-pass-qr':{const r=await M('gate_pass_requests').findById(b.requestId);if(!r||r.student_id!==req.user.id)throw Error('Gate pass not found');if(r.status!=='approved')throw Error('Gate pass is not approved');const token=crypto.randomBytes(32).toString('hex');r.qr_token_hash=crypto.createHash('sha256').update(token).digest('hex');r.qr_token_expires_at=new Date(Date.now()+7*86400000).toISOString();await r.save();data={success:true,qr:{requestId:String(r._id),token,expiresAt:r.qr_token_expires_at}};break;}
case'verify-gate-pass':{if(!['security','super_admin','campus_admin'].includes(req.user.role))throw Error('Security access required');const hash=crypto.createHash('sha256').update(b.token||'').digest('hex');const r=await M('gate_pass_requests').findOne({qr_token_hash:hash});if(!r)throw Error('Invalid QR code');if(r.status!=='approved')throw Error('Only an approved gate pass can be verified');if(!r.qr_token_expires_at||new Date(r.qr_token_expires_at)<new Date())throw Error('QR code expired');const action=b.action;if(!['entry','exit','return','campus_exit','campus_return'].includes(action))throw Error('Invalid verification action');const lat=Number(b.latitude),lon=Number(b.longitude);const centerLat=process.env.CAMPUS_GEOFENCE_LAT?.trim()?Number(process.env.CAMPUS_GEOFENCE_LAT):NaN,centerLon=process.env.CAMPUS_GEOFENCE_LON?.trim()?Number(process.env.CAMPUS_GEOFENCE_LON):NaN,radius=Number(process.env.CAMPUS_GEOFENCE_RADIUS_M||5);if(Number.isFinite(centerLat)&&Number.isFinite(centerLon)){if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat < -90||lat > 90||lon < -180||lon > 180)throw Error('A valid GPS location is required for gate pass verification. Allow location access and try again.');const rad=x=>x*Math.PI/180;const dLat=rad(lat-centerLat),dLon=rad(lon-centerLon);const a=Math.sin(dLat/2)**2+Math.cos(rad(centerLat))*Math.cos(rad(lat))*Math.sin(dLon/2)**2;const distance=6371000*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));if(distance>radius)throw Error(`Outside campus geofence (${Math.round(distance)}m away; allowed ${radius}m)`);}
const key=['campus_return','return'].includes(action)?'return_verified_at':['campus_exit','exit'].includes(action)?'exit_verified_at':'entry_verified_at';if(r[key])throw Error(`${action} already recorded`);if(['campus_return','return'].includes(action)&&!r.exit_verified_at)throw Error('Campus exit must be recorded before return');r[key]=new Date().toISOString();if(['return','campus_return'].includes(action))r.status='completed';await r.save();await M('gate_pass_verifications').create({request_id:String(r._id),verified_by:req.user.id,action,latitude:Number.isFinite(lat)?lat:null,longitude:Number.isFinite(lon)?lon:null,verification_method:Number.isFinite(centerLat)&&Number.isFinite(centerLon)?'qr+geofence':'qr',verified_at:new Date().toISOString()});await M('event_notifications').create({user_id:r.student_id,title:'Gate pass movement recorded',message:`Your campus ${['return','campus_return'].includes(action)?'return':'exit'} was verified.`,is_read:false,created_at:new Date().toISOString()});data={success:true,request:safe(r),studentName:(await User.findById(r.student_id).lean())?.full_name||'Student',purpose:r.reason||'',message:`${action} verified`};break;}
case'event-attendance':{const action=b.action||b.operation;if(action==='issue'){if(req.user.role!=='student')throw Error('Student access required');const reg=await M('event_registrations').findById(b.registrationId);if(!reg||reg.student_id!==req.user.id)throw Error('Registration not found');const token=crypto.randomBytes(24).toString('hex');reg.attendance_token_hash=crypto.createHash('sha256').update(token).digest('hex');reg.attendance_token_expires_at=new Date(Date.now()+30*60000).toISOString();await reg.save();data={success:true,qr:{token,registrationId:String(reg._id),expiresAt:reg.attendance_token_expires_at}};}else if(action==='verify'){if(!['event_coordinator','campus_admin','super_admin','hod','staff'].includes(req.user.role))throw Error('Not authorized');if(!b.eventId)throw Error('Choose an event before scanning attendance');const hash=crypto.createHash('sha256').update(b.token||'').digest('hex');const reg=await M('event_registrations').findOne({attendance_token_hash:hash});if(!reg||new Date(reg.attendance_token_expires_at||0)<new Date())throw Error('Invalid or expired attendance QR');if(String(reg.event_id)!==String(b.eventId))throw Error('This attendance QR belongs to a different event');reg.attendance_status='present';reg.attended_at=new Date().toISOString();reg.marked_by=req.user.id;await reg.save();await M('event_notifications').create({user_id:reg.student_id,event_id:reg.event_id,title:'Event attendance recorded',message:'Your attendance has been recorded.',is_read:false,created_at:new Date().toISOString()});data={success:true,registration:safe(reg)};}else{if(!['event_coordinator','campus_admin','super_admin','hod','staff'].includes(req.user.role))throw Error('Not authorized');const reg=await M('event_registrations').findById(b.registrationId);if(!reg)throw Error('Registration not found');reg.attendance_status='present';reg.attended_at=new Date().toISOString();reg.marked_by=req.user.id;await reg.save();await M('event_notifications').create({user_id:reg.student_id,event_id:reg.event_id,title:'Event attendance recorded',message:'Your attendance has been recorded.',is_read:false,created_at:new Date().toISOString()});data={success:true,registration:safe(reg)};}break;}
case'review-hall-booking':{
 if(!['super_admin','campus_admin'].includes(req.user.role))throw Object.assign(new Error('Not authorized'),{status:403});
 const id=b.bookingId||b.booking_id;const r=await M('hall_bookings').findById(id);if(!r)throw Error('Booking not found');
 const decision=b.decision||b.status;if(!['approved','rejected'].includes(decision))throw Error('Decision must be approved or rejected');if(r.status!=='pending')throw Error('Only pending bookings can be reviewed');
 if(decision==='rejected'&&!String(b.reviewComment||b.comments||b.remark||'').trim())throw Error('A rejection reason is required');
 if(decision==='approved'){
  const conflict=await M('hall_bookings').findOne({_id:{$ne:String(r._id)},hall_id:r.hall_id,booking_date:r.booking_date,status:'approved',start_time:{$lt:r.end_time},end_time:{$gt:r.start_time}});
  const eventConflict=await M('events').findOne({venue_id:r.hall_id,event_date:r.booking_date,status:{$in:['approved','pending_hod','pending_admin']},start_time:{$lt:r.end_time},end_time:{$gt:r.start_time}});
  if(conflict||eventConflict)throw Error('This hall has an overlapping approved booking or event.');
 }
 const now=new Date().toISOString();r.status=decision;r.reviewed_by=req.user.id;r.reviewed_at=now;r.review_comment=String(b.reviewComment||b.comments||b.remark||'').trim();r.updated_at=now;await r.save();
 await M('event_notifications').create({user_id:r.requested_by,title:'Hall booking update',message:`Your hall booking was ${decision}.${r.review_comment?` Reason: ${r.review_comment}`:''}`,is_read:false,created_at:now});
 data={success:true,booking:safe(r)};break;
 }
case'latecomer-threshold-proposal':{
 if(!['staff','security'].includes(u.role))throw Object.assign(new Error('Only Staff and Security can record late arrivals.'),{status:403});
 const student=await User.findById(p.studentId).lean();
 if(!student||student.role!=='student')throw Error('Student record not found.');
 const indiaNow=new Date(Date.now()+330*60*1000);indiaNow.setUTCHours(0,0,0,0);indiaNow.setUTCDate(indiaNow.getUTCDate()-((indiaNow.getUTCDay()+6)%7));
 const weekStart=new Date(indiaNow.getTime()-330*60*1000).toISOString();
 const count=await M('latecomer_records').countDocuments({student_id:String(student._id),arrival_at:{$gte:weekStart}});
 if(count<=3){data={success:true,notified:false,count};break;}
 const departmentId=student.department_id||student.academic_department_id;
 if(!departmentId){data={success:true,notified:false,count,warning:'The student has no assigned department, so no HOD could be notified.'};break;}
 const hods=await User.find({role:'hod',is_active:{$ne:false},$or:[{department_id:String(departmentId)},{academic_department_id:String(departmentId)}]}).select('_id').lean();
 const weekLabel=indiaNow.toISOString().slice(0,10);
 const title='Weekly late-arrival concern proposal';
 const message=`${student.full_name||'A student'} (${student._id}) recorded more than three late arrivals during the week starting ${weekLabel}. Please review the Weekly Latecomer Review and decide whether to contact the parent or guardian.`;
 let notified=0;
 for(const hod of hods){const userId=String(hod._id);if(await M('event_notifications').exists({user_id:userId,title,message}))continue;await M('event_notifications').create({user_id:userId,title,message,is_read:false,created_at:now});notified++;}
 data={success:true,notified:notified>0,count,hodCount:hods.length};break;
 }
case'classify-weekly-latecomers':{
 if(req.user.role!=='hod')throw Object.assign(new Error('Only HODs can prepare parent-contact proposals.'),{status:403});
 const students=(Array.isArray(b.students)?b.students:[]).slice(0,100).map((item,index)=>({index,count:Math.max(0,Math.floor(Number(item?.count)||0)),studentName:String(item?.studentName||'the student').trim().slice(0,100),departmentName:String(item?.departmentName||'your department').trim().slice(0,100)}));
 if(!students.length){data={success:true,classifications:[],provider:'rules'};break;}
 const parentMessage=(item)=>`Dear Parent/Guardian of ${item.studentName},\n\nI hope you are well. Our attendance records show that ${item.studentName} has arrived late to college ${item.count} times this week. We would like to discuss this concern with you and understand how we can support ${item.studentName}.\n\nYour attendance at an in-person meeting with the Head of Department is required. The HOD will contact you to arrange a suitable meeting time. We appreciate your cooperation and partnership in supporting ${item.studentName}.\n\nRespectfully,\nHead of Department, ${item.departmentName}`;
 const makeFallback=()=>students.map(item=>({index:item.index,classification:item.count>3?'parent_concern':'monitor',rationale:item.count>3?'More than three late arrivals were recorded this week. HOD review is recommended.':'Continue monitoring this student’s arrival pattern.',parentContactMessage:item.count>3?parentMessage(item):null}));
 try{
  const result=await generateAI({system:'Review weekly student late-arrival counts. Return JSON only as {"classifications":[{"index":number,"classification":"monitor"|"parent_concern","rationale":string,"parentContactMessage":string|null}]}. Use parent_concern only when count is greater than 3. For parent_concern, write a brief, respectful, supportive, ready-to-copy message addressed to the parent/guardian. Say that a meeting in person with the HOD is mandatory and the HOD will contact them to arrange a suitable time. Describe the student as arriving late to college, not late to class. Do not blame, threaten, invent reasons, or claim anyone has already been contacted. For monitor, parentContactMessage must be null. This is a HOD-reviewed proposal only.',prompt:JSON.stringify({students}),json:true,maxChars:6000,maxOutputTokens:900});
  const parsed=JSON.parse(result.content);const byIndex=new Map((Array.isArray(parsed.classifications)?parsed.classifications:[]).map(item=>[Number(item.index),item]));
  data={success:true,provider:result.provider,classifications:students.map(item=>{const ai=byIndex.get(item.index);const concern=item.count>3;let message=typeof ai?.parentContactMessage==='string'&&ai.parentContactMessage.trim()?ai.parentContactMessage.trim():parentMessage(item);if(concern){message=message.replace(/please feel free to[^.\n]*(?:discuss|contact|reach)[^.\n]*\.?/gi,'').replace(/please contact the .*? at your convenience\.?/gi,'').replace(/\b(?:late for|late to) class\b/gi,'late to college').trim().slice(0,950);message+=`\n\nYour attendance at an in-person meeting with the HOD is mandatory. The HOD will contact you to arrange a suitable meeting time.`;}return {index:item.index,classification:concern?'parent_concern':'monitor',rationale:typeof ai?.rationale==='string'?ai.rationale.slice(0,240):(concern?'More than three late arrivals to college were recorded this week. A mandatory in-person parent meeting is proposed for HOD review.':'Continue monitoring this student’s arrival pattern.'),parentContactMessage:concern?message.slice(0,1600):null};})};
 }catch(error){data={success:true,provider:'rules-fallback',classifications:makeFallback(),warning:error instanceof Error?error.message:'AI classification unavailable; threshold rules used.'};}
 break;
}
case'classify-complaint':{const title=String(b.title||'').slice(0,180),description=String(b.description||'').slice(0,900);try{const result=await generateAI({system:'You classify campus complaints. Return JSON only with category, priority, department, summary, priorityReason, aiPriorityReason. Priority must be Low, Medium, High or Urgent. Suggest only; human review is required.',prompt:JSON.stringify({title,description,location:b.location,existingCategory:b.category}),json:true,maxChars:1800});data={success:true,analysis:{...JSON.parse(result.content),aiSummary:JSON.parse(result.content).summary,provider:result.provider}};}catch(err){const text=`${title} ${description}`.toLowerCase();const priority=/fire|shock|electric|injury|danger|urgent|water leak|security/.test(text)?'Urgent':/broken|damage|not working|failure|leak/.test(text)?'High':'Medium';const category=/wifi|internet|network/.test(text)?'Wi-Fi':/water/.test(text)?'Drinking Water':/washroom|toilet/.test(text)?'Washroom':/projector|smart board|classroom/.test(text)?'Classroom':b.category||'Other';data={success:true,analysis:{category,summary:description.slice(0,240)||title,priority,department:'Manual assignment required',aiSummary:description.slice(0,240)||title,aiPriorityReason:'AI provider unavailable; deterministic keyword fallback used.',priorityReason:'Fallback classification. Please review manually.',provider:'rules-fallback'}};}break;}
case'suggest-complaint-groups':{if(!['super_admin','campus_admin','hod'].includes(req.user.role))throw Error('Admin access required');const rows=await M('complaints').find({status:{$ne:'Resolved'}}).lean();const buckets=new Map();for(const c of rows){const key=`${c.category||'Other'}::${String(c.location||'').toLowerCase()}`;if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(c);}const suggestedGroups=[...buckets.entries()].filter(([,v])=>v.length>1).map(([key,v])=>({groupId:key,complaintIds:v.map(x=>String(x._id)),complaintCodes:v.map(x=>x.code||String(x._id).slice(-6)),reason:`Similar category and location: ${key.replace('::',' at ')}`,count:v.length}));for(const group of suggestedGroups){await M('complaints').updateMany({_id:{$in:group.complaintIds}},{$set:{similarity_group:group.groupId,similarity_status:'suggested',similarity_reason:group.reason}});}data={success:true,suggestedGroups};break;}
case'solvix-orchestrator':{if(!['super_admin','campus_admin','hod'].includes(req.user.role))throw Error('Admin access required');const task=String(b.task||'analysis').slice(0,80);const result=await generateAI({system:'You are Vaishnav One campus operations AI. Return JSON only. Analyze only supplied context and do not invent facts.',prompt:JSON.stringify({task,context:b}).slice(0,2200),json:true,maxChars:2400});data={success:true,task,provider:result.provider,result:JSON.parse(result.content)};break;}
default:throw Object.assign(new Error(`Function ${req.params.name} is not implemented`),{status:501});}
res.json({data});}catch(e){res.status(e.status||400).json({success:false,error:e.message});}});
export default router;
