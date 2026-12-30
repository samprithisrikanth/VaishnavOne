import { validNewPassword, passwordGuidance, validEmail } from '../middleware/authLimits.js';
import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';
import { allow } from '../middleware/auth.js';
import { generateAI } from '../services/aiAssistant.js';
import { publishNotification } from '../services/liveNotifications.js';
import { gatePassScanWindows, parseCampusDateTime } from '../utils/gatePassTiming.js';
const router=Router();
const M=modelFor;
const get=async(c,f)=>M(c).findOne(f);
const safe=doc=>{if(!doc)return null;const x=doc.toObject?doc.toObject():{...doc};x.id=String(x._id);delete x._id;delete x.__v;delete x.qr_token_hash;delete x.attendance_token_hash;delete x.password_hash;return x;};
async function eventSettings(){const row=await M('event_management_settings').findOne({setting_key:'platform'}).lean();return row?.settings||{};}
async function logEventAction(user,action,eventId,summary,metadata={}){await M('event_activity_logs').create({actor_id:user.id,actor_name:user.full_name||user.name||user.email,actor_role:user.role,action,event_id:eventId?String(eventId):null,summary,metadata,created_at:new Date().toISOString()});}
async function newTeamJoinCode(){let code;do{code=crypto.randomBytes(4).toString('hex').toUpperCase();}while(await M('event_team_members').exists({join_code:code}));return code;}
async function teamView(team,registrationId=null){const memberIds=(team.member_ids||[]).map(String);const users=await User.find({_id:{$in:memberIds}}).lean();return {id:String(team._id),event_id:team.event_id,team_name:team.team_name,join_code:team.join_code,created_by:team.created_by||team.leader_id,created_at:team.created_at,member_count:memberIds.length,registration_id:registrationId,members:memberIds.map(id=>({student_id:id,student_name:users.find(x=>String(x._id)===id)?.full_name||'Student',is_leader:id===String(team.leader_id||team.created_by),joined_at:team.created_at}))};}
export async function createCampusEvent(p,u){
  if(!['super_admin','campus_admin','hod','staff','event_coordinator'].includes(u.role))throw Object.assign(new Error('Not authorized to create events'),{status:403});
  if(u.role==='campus_admin'&&(await eventSettings()).campus_admin_permissions?.manage_events===false)throw Object.assign(new Error('Super Admin has not granted event management permission.'),{status:403});
  const title=String(p.p_title||'').trim(),date=String(p.p_event_date||''),start=String(p.p_start_time||''),end=String(p.p_end_time||'');
  const capacity=Number(p.p_capacity||0),departmentScope=String(p.p_department_scope||'department')==='all'?'all':'department',departmentId=departmentScope==='all'?null:String(p.p_department_id||'').trim()||null;
  const registrationType=String(p.p_registration_type||'individual');
  const minTeamSize=registrationType==='team'?Number(p.p_min_team_size):1;
  const maxTeamSize=registrationType==='team'?Number(p.p_max_team_size):1;
  if(!title||!date||!start||!end||end<=start||!Number.isInteger(capacity)||capacity<1)throw Error('Enter an event title, valid date/time and participant capacity.');
  const eventPolicy=await eventSettings();
  if(eventPolicy.max_event_capacity&&capacity>Number(eventPolicy.max_event_capacity))throw Error(`Event capacity cannot exceed ${eventPolicy.max_event_capacity}.`);
  if(!['individual','team'].includes(registrationType))throw Error('Choose individual or team registration.');
  if(registrationType==='team'&&(!Number.isInteger(minTeamSize)||!Number.isInteger(maxTeamSize)||minTeamSize<2||maxTeamSize<minTeamSize||maxTeamSize>capacity))throw Error('Enter valid team size limits within the event capacity.');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!/^\d{2}:\d{2}$/.test(start)||!/^\d{2}:\d{2}$/.test(end))throw Error('Use a valid event date and time.');
  const startsAt=new Date(`${date}T${start}:00+05:30`);
  if(Number.isNaN(startsAt.getTime())||startsAt<=new Date())throw Error('Event date and time must be in the future (India time).');
  if(Number(eventPolicy.min_notice_hours)>0&&startsAt.getTime()-Date.now()<Number(eventPolicy.min_notice_hours)*3600000)throw Error(`Events must be scheduled at least ${eventPolicy.min_notice_hours} hours in advance.`);
  if(departmentScope==='department'&&!departmentId)throw Error('Choose a department for this event, or select All departments.');
  if(departmentId&&!await M('departments').exists({_id:departmentId,is_active:{$ne:false}}))throw Error('The selected department is unavailable.');
  const hall=await M('campus_halls').findById(p.p_venue_id);
  if(!hall||hall.is_active===false)throw Error('Select an active campus venue.');
  if(capacity>Number(hall.capacity))throw Error(`The selected hall capacity is ${hall.capacity}.`);
  const bookingConflict=await M('hall_bookings').findOne({hall_id:String(hall._id),booking_date:date,status:{$in:['approved','pending']},start_time:{$lt:end},end_time:{$gt:start}});
  const eventConflict=await M('events').findOne({venue_id:String(hall._id),event_date:date,status:{$in:['approved','pending_hod','pending_admin']},start_time:{$lt:end},end_time:{$gt:start}});
  if(bookingConflict||eventConflict)throw Error('The selected hall has a booking or event conflict for this time slot.');
  const now=new Date().toISOString();
   const nextStage='pending_admin';
  const objectives=Array.isArray(p.p_objectives)?p.p_objectives.map(x=>String(x).trim()).filter(Boolean).slice(0,8):[];
  const resourceRequirements=Array.isArray(p.p_resource_requirements)?p.p_resource_requirements.map(x=>String(x).trim()).filter(Boolean).slice(0,20):[];
   const doc=await M('events').create({title,category:String(p.p_category||'Other'),description:String(p.p_description||'').trim(),chief_guest:String(p.p_chief_guest||'').trim().slice(0,180),objectives,resource_requirements:resourceRequirements,event_date:date,start_time:start,end_time:end,venue_id:String(hall._id),capacity,registration_type:registrationType,min_team_size:minTeamSize,max_team_size:maxTeamSize,created_by:u.id,department_id:departmentId,department_scope:departmentScope,status:nextStage,approval_status:'pending',hod_approval_status:'approved',campus_approval_status:'pending',published:false,created_at:now,updated_at:now});
   await M('event_notifications').create({event_id:String(doc._id),user_id:u.id,title:'Event proposal submitted',message:`${doc.title} has been submitted for Campus Admin approval.`,is_read:false,created_at:now});
   const reviewers=eventPolicy.notify_admins_on_submission===false?[]:await User.find({role:{$in:['campus_admin','super_admin']},is_active:true}).select('_id').lean();
   if(reviewers.length)await M('event_notifications').insertMany(reviewers.map(x=>({event_id:String(doc._id),user_id:String(x._id),title:'Event awaiting campus approval',message:`${doc.title} requires Campus Admin review.`,is_read:false,created_at:now})));
  await logEventAction(u,'event_created',doc._id,`Submitted ${doc.title}`,{department_id:departmentId,venue_id:String(hall._id),status:nextStage});
  return doc;
}

async function rpc(name,p,u){
 const now=new Date().toISOString();
 switch(name){
 case'create_gate_pass_request':{
  if(u.role!=='student')throw Object.assign(new Error('Only students can request a gate pass'),{status:403});
  const departure=parseCampusDateTime(p.p_departure_at),expected=parseCampusDateTime(p.p_expected_return_at);
  if(!p.p_reason?.trim()||!p.p_destination?.trim()||!['shift_1','shift_2'].includes(p.p_shift)||!Number.isFinite(departure.getTime())||!Number.isFinite(expected.getTime())||departure<=new Date()||expected<=departure)throw Error('Provide a reason, destination, college shift and valid future departure/return times.');
  const departmentId=u.department_id||u.academic_department_id||null;
  if(!departmentId)throw Error('Your account is not assigned to a department. Contact the Super Admin before requesting a gate pass.');
  const doc=await M('gate_pass_requests').create({
   student_id:u.id,department_id:departmentId,reason:p.p_reason.trim(),destination:p.p_destination.trim(),
   departure_at:departure.toISOString(),expected_return_at:expected.toISOString(),shift:p.p_shift,status:'pending',
   reviewed_by:null,reviewed_at:null,review_comment:'',entry_verified_at:null,exit_verified_at:null,return_verified_at:null,
   qr_token_hash:null,qr_token_expires_at:null,created_at:now,updated_at:now
  });
  const reviewers=await User.find({role:{$in:['hod','campus_admin','super_admin']},is_active:true,...(departmentId?{$or:[{department_id:departmentId},{academic_department_id:departmentId}]}:{})}).select('_id').lean();
  if(reviewers.length)await M('event_notifications').insertMany(reviewers.map(x=>({user_id:String(x._id),title:'New gate pass request',message:`A student submitted a gate pass request for ${doc.destination}.`,is_read:false,created_at:now})));
  return safe(doc);
 }
 case'create_campus_event':return String((await createCampusEvent(p,u))._id);
 case'review_campus_event':{
   if(!['campus_admin','super_admin'].includes(u.role))throw Object.assign(new Error('Only Campus Admin can approve or reject events.'),{status:403});
  const eventId=String(p.p_event_id||''),decision=String(p.p_decision||'').toLowerCase();
  if(!['approved','rejected'].includes(decision))throw Error('Decision must be approved or rejected.');
  const e=await M('events').findById(eventId);if(!e)throw Error('Event not found.');
  const stage=e.status;
  let level;
   if(u.role==='campus_admin'){
    const settings=await eventSettings();if(settings.campus_admin_permissions?.review_events===false)throw Object.assign(new Error('Super Admin has not granted event review permission.'),{status:403});
     if(!['pending_admin','pending_hod'].includes(stage))throw Error('This event is not waiting for Campus Admin approval.');
    level='campus_admin';
  }else{
     if(!['pending_admin','pending_hod'].includes(stage))throw Error('This event is not waiting for Campus Admin approval.');
     level='campus_admin';
  }
  const now=new Date().toISOString();
  await M('event_approvals').create({event_id:eventId,approval_level:level,reviewer_id:u.id,decision,comments:String(p.p_comments||'').trim(),reviewed_at:now,created_at:now});
   {
    e.campus_approval_status=decision;
    e.status=decision==='approved'?'approved':'rejected';
    e.approval_status=decision;
    e.published=decision==='approved';
    e.published_at=decision==='approved'?now:null;
    if(decision==='approved'){
       const audienceFilter=e.department_scope==='all'?{}:{$or:[{department_id:e.department_id},{academic_department_id:e.department_id}]};
       const students=await User.find({role:'student',is_active:true,...audienceFilter}).select('_id').lean();
      if(students.length)await M('event_notifications').insertMany(students.map(st=>({event_id:eventId,user_id:String(st._id),title:'New campus event published',message:`${e.title} is now open for registration.`,is_read:false,created_at:now})));
       const hodFilter=e.department_scope==='all'?{}:{$or:[{department_id:e.department_id},{academic_department_id:e.department_id}]};
       const hods=await User.find({role:'hod',is_active:true,...hodFilter}).select('_id').lean();
       if(hods.length)await M('event_notifications').insertMany(hods.map(hod=>({event_id:eventId,user_id:String(hod._id),title:'Campus event published',message:`${e.title} has been approved and will be visible to ${e.department_scope==='all'?'all departments':'your department'} students.`,is_read:false,created_at:now})));
    }
  }
  e.updated_at=now;await e.save();
  await logEventAction(u,`event_${level}_${decision}`,eventId,`${decision==='approved'?'Approved':'Rejected'} ${e.title} at ${level} review`,{comments:String(p.p_comments||'').trim(),status:e.status});
   await M('event_notifications').create({event_id:eventId,user_id:e.created_by,title:'Event approval update',message:decision==='approved'?'Your event was approved and published.':'Your event was rejected by Campus Admin.',is_read:false,created_at:now});
  return String(e._id);
 }
  case'register_for_campus_event':{if(u.role!=='student')throw Error('Only students can register');const e=await M('events').findById(p.p_event_id);if(!e||e.status!=='approved'||e.published===false)throw Error('Event is not open for registration');const student=await User.findById(u.id).select('department_id academic_department_id').lean();const studentDept=String(student?.department_id||student?.academic_department_id||'');const restricted=e.department_scope==='department'||(e.department_scope!=='all'&&Boolean(e.department_id));if(restricted&&String(e.department_id||'')!==studentDept)throw Object.assign(new Error('This event is available to students in its selected department only.'),{status:403});if(e.registration_type==='team')throw Error('This event requires team registration');if(await M('event_registrations').exists({event_id:p.p_event_id,student_id:u.id}))throw Error('Already registered');const count=await M('event_registrations').countDocuments({event_id:p.p_event_id,status:'registered'});if(e.capacity&&count>=e.capacity)throw Error('Event is full');const r=await M('event_registrations').create({event_id:p.p_event_id,student_id:u.id,status:'registered',registered_at:now});await M('event_notifications').create({user_id:u.id,event_id:p.p_event_id,title:'Event registration confirmed',message:`Your registration for ${e.title} is confirmed.`,is_read:false,created_at:now});return String(r._id);}
 case'get_event_participants':{if(!['super_admin','campus_admin','hod','staff','event_coordinator'].includes(u.role))throw Error('Not authorized to view participants');const event=await M('events').findById(p.p_event_id).lean();if(!event)throw Error('Event not found');const regs=await M('event_registrations').find({event_id:p.p_event_id}).lean();const ids=regs.map(r=>r.student_id);const dept=u.department_id||u.academic_department_id;const userFilter={_id:{$in:ids},role:'student'};if(['staff','hod'].includes(u.role)){if(!dept)throw Object.assign(new Error('Your account must be assigned to a department to view participants.'),{status:403});userFilter.$or=[{department_id:String(dept)},{academic_department_id:String(dept)}];if(event.department_scope!=='all'&&String(event.department_id||'')!==String(dept))throw Object.assign(new Error('You may only view participants for events in your department.'),{status:403});}const users=await User.find(userFilter).select('_id full_name department_id academic_department_id').lean();const visibleIds=new Set(users.map(x=>String(x._id)));return regs.filter(r=>visibleIds.has(String(r.student_id))).map(r=>({registration_id:String(r._id),student_id:r.student_id,student_name:users.find(x=>String(x._id)===String(r.student_id))?.full_name||'Student',registration_status:r.attendance_status==='present'?'attended':r.status,registered_at:r.registered_at,team_name:r.team_name||null}));}
 case'get_event_feedback_summary':{if(!['super_admin','campus_admin','hod','staff','event_coordinator'].includes(u.role))throw Error('Not authorized to view feedback');const rows=await M('event_feedback').find({event_id:p.p_event_id}).lean();const avg=rows.length?rows.reduce((s,x)=>s+Number(x.rating||0),0)/rows.length:0;return {total_responses:rows.length,average_rating:Number(avg.toFixed(2)),rating_breakdown:{1:rows.filter(x=>Number(x.rating)===1).length,2:rows.filter(x=>Number(x.rating)===2).length,3:rows.filter(x=>Number(x.rating)===3).length,4:rows.filter(x=>Number(x.rating)===4).length,5:rows.filter(x=>Number(x.rating)===5).length},recent_comments:rows.filter(x=>x.comments).slice(-5).map(x=>x.comments)};}
 case'create_event_team':{
  if(u.role!=='student')throw Object.assign(new Error('Only students can create event teams.'),{status:403});
  const eventId=String(p.p_event_id||''),teamName=String(p.p_team_name||'').trim();
  const e=await M('events').findById(eventId);
   if(!e||e.status!=='approved'||e.published===false||e.registration_type!=='team')throw Error('This event is not open for team registration.');
    const student=await User.findById(u.id).select('department_id academic_department_id').lean();const restricted=e.department_scope==='department'||(e.department_scope!=='all'&&Boolean(e.department_id));if(restricted&&String(e.department_id||'')!==String(student?.department_id||student?.academic_department_id||''))throw Object.assign(new Error('This event is available to students in its selected department only.'),{status:403});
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
   if(!e||e.status!=='approved'||e.published===false||e.registration_type!=='team')throw Error('This event is not open for team registration.');
    const student=await User.findById(u.id).select('department_id academic_department_id').lean();const restricted=e.department_scope==='department'||(e.department_scope!=='all'&&Boolean(e.department_id));if(restricted&&String(e.department_id||'')!==String(student?.department_id||student?.academic_department_id||''))throw Object.assign(new Error('This event is available to students in its selected department only.'),{status:403});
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
   if(u.role==='student'){if(e.status!=='approved'||e.published===false)throw Error('This event is not available for registration.');const student=await User.findById(u.id).select('department_id academic_department_id').lean();const restricted=e.department_scope==='department'||(e.department_scope!=='all'&&Boolean(e.department_id));if(restricted&&String(e.department_id||'')!==String(student?.department_id||student?.academic_department_id||''))throw Object.assign(new Error('This event is available to students in its selected department only.'),{status:403});}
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
  if(u.role==='hod'&&(!c.department_id||c.department_id!==(u.department_id||u.academic_department_id)))throw Object.assign(new Error('Department access denied.'),{status:403});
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
 case'review_student_complaint':{if(!['super_admin','campus_admin','hod'].includes(u.role))throw Error('Not authorized');const c=await M('complaints').findById(p.p_complaint_id);if(!c)throw Error('Complaint not found');if(u.role==='hod'&&(!c.department_id||c.department_id!==(u.department_id||u.academic_department_id)))throw Error('Department access denied');c.status=String(p.p_decision).toLowerCase()==='verified'?'Verified':'Rejected';c.review_remark=p.p_remark||null;c.updated_at=now;await c.save();await M('event_notifications').create({user_id:c.submitted_by,title:'Complaint review update',message:`Your complaint ${c.code||''} was ${c.status.toLowerCase()}.`,is_read:false,created_at:now});return true;}
 case'review_complaint_group':{if(!['super_admin','campus_admin','hod'].includes(u.role))throw Error('Not authorized');const rows=await M('complaints').find({similarity_group:String(p.p_group_id||''),...(u.role==='hod'?{department_id:u.department_id||u.academic_department_id||'__no_department__'}:{})});for(const c of rows){c.similarity_status=p.p_decision;c.updated_at=now;await c.save();}return rows.length;}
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
router.post('/functions/:name',async(req,res)=>{try{const b=req.body||{};const now=new Date().toISOString();let data;
switch(req.params.name){
case'create-staff':case'create-event-account':{if(!['super_admin','campus_admin'].includes(req.user.role))throw Error('Admin access required');const role=b.role||(req.params.name==='create-staff'?'staff':'event_coordinator');const email=b.email?.toLowerCase().trim();if(!email||!b.password)throw Error('Email and password required');if(!['super_admin','campus_admin','hod','staff','student','security','maintenance','event_coordinator','apollo_caretaker','librarian'].includes(role))throw Error('Invalid user role');if(role==='apollo_caretaker'&&req.user.role!=='super_admin')throw Error('Only a Super Admin can create an Apollo Caretaker account.');if(role==='librarian'&&req.user.role!=='super_admin')throw Error('Only a Super Admin can create a Librarian account.');if(!validEmail(email))throw Error('Enter a valid sign-in email.');if(!validNewPassword(b.password))throw Error(passwordGuidance);if(req.user.role==='campus_admin'&&role==='super_admin')throw Error('Campus administrators cannot create super admins');const departmentId=b.department_id||b.departmentId||b.academic_department_id||b.academicDepartmentId||null;if(['hod','staff','student','maintenance','event_coordinator'].includes(role)&&!departmentId)throw Error('A department is required for this role');if(departmentId&&!await M('departments').exists({_id:departmentId,is_active:{$ne:false}}))throw Error('Selected department does not exist or is inactive');const u=await User.create({full_name:b.full_name||b.name||email.split('@')[0],email,password_hash:await bcrypt.hash(b.password,12),role,department_id:departmentId,academic_department_id:departmentId,register_number:b.register_number||null,academic_year:b.academic_year||null,section:b.section||null});data={success:true,user:{id:String(u._id),email:u.email,role:u.role}};break;}
case'review-gate-pass':{if(!['super_admin','campus_admin','hod'].includes(req.user.role))throw Error('Not authorized');if(!['approved','rejected'].includes(b.decision))throw Error('Decision must be approved or rejected');const r=await M('gate_pass_requests').findById(b.requestId);if(!r)throw Error('Gate pass not found');if(r.status!=='pending')throw Error('Only pending gate passes can be reviewed');if(req.user.role==='hod'&&String(r.department_id)!==String(req.user.department_id||req.user.academic_department_id||''))throw Error('Department access denied');if(b.decision==='rejected'&&!String(b.reviewComment||'').trim())throw Error('A rejection reason is required');r.status=b.decision;r.reviewed_by=req.user.id;r.reviewed_at=new Date().toISOString();r.review_comment=b.reviewComment||'';let qr=null;if(b.decision==='approved'){const windows=gatePassScanWindows(r);if(!windows||windows.returnOpensAt>windows.returnClosesAt||windows.returnClosesAt<=new Date())throw Error('Gate pass return time does not have a valid scan window.');const token=crypto.randomBytes(32).toString('hex');r.qr_token_hash=crypto.createHash('sha256').update(token).digest('hex');r.qr_token_expires_at=windows.returnClosesAt.toISOString();qr={requestId:String(r._id),token,expiresAt:r.qr_token_expires_at};}await r.save();await M('event_notifications').create({user_id:r.student_id,title:'Gate pass review update',message:`Your gate pass request was ${r.status}.`,is_read:false,created_at:new Date().toISOString()});data={success:true,request:safe(r),qr};break;}
case'issue-gate-pass-qr':{const r=await M('gate_pass_requests').findById(b.requestId);if(!r||r.student_id!==req.user.id)throw Error('Gate pass not found');if(r.status!=='approved')throw Error('Gate pass is not approved');const windows=gatePassScanWindows(r);if(!windows||windows.returnOpensAt>windows.returnClosesAt||windows.returnClosesAt<=new Date())throw Error('The gate pass return scan window has passed or is invalid.');const token=crypto.randomBytes(32).toString('hex');r.qr_token_hash=crypto.createHash('sha256').update(token).digest('hex');r.qr_token_expires_at=windows.returnClosesAt.toISOString();await r.save();data={success:true,qr:{requestId:String(r._id),token,expiresAt:r.qr_token_expires_at}};break;}
case'gate-pass-verification-settings':{
 if(!['security','super_admin','campus_admin'].includes(req.user.role))throw Object.assign(new Error('Security access required'),{status:403});
 const latitude=process.env.CAMPUS_GEOFENCE_LAT?.trim(),longitude=process.env.CAMPUS_GEOFENCE_LON?.trim();
 data={locationRequired:!!latitude&&!!longitude&&Number.isFinite(Number(latitude))&&Number.isFinite(Number(longitude))};break;
}
case'verify-gate-pass':{
 if(!['security','super_admin','campus_admin'].includes(req.user.role))throw Object.assign(new Error('Security access required'),{status:403});
 const hash=crypto.createHash('sha256').update(b.token||'').digest('hex');const r=await M('gate_pass_requests').findOne({qr_token_hash:hash});if(!r)throw Error('This QR code is invalid or has been replaced. Ask the student to show their latest gate pass QR.');if(b.requestId&&String(r._id)!==String(b.requestId))throw Error('This QR code does not match the gate pass.');if(r.status!=='approved')throw Error('Only an approved gate pass can be verified');
 if(!r.qr_token_expires_at||!Number.isFinite(new Date(r.qr_token_expires_at).getTime())||new Date(r.qr_token_expires_at)<=new Date())throw Error('This gate pass QR has expired. Ask the student to generate a current QR if their approved scan window is still open.');
 const action=b.action;if(!['entry','exit','return','campus_exit','campus_return'].includes(action))throw Error('Invalid verification action');
 const nowDate=new Date();const windows=gatePassScanWindows(r);if(!windows)throw Error('Gate pass has invalid departure or return dates.');
 const exitAction=['campus_exit','exit'].includes(action);const returnAction=['campus_return','return'].includes(action);
 const displayTime=(date)=>date.toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit',timeZone:process.env.CAMPUS_TIMEZONE||'Asia/Kolkata'});
 if(exitAction&&nowDate<windows.exitOpensAt)throw Error(`Exit scanning opens at ${displayTime(windows.exitOpensAt)} (15 minutes before the approved exit time).`);
 if(exitAction&&nowDate>windows.exitClosesAt)throw Error('The gate pass exit scan window has closed.');
 if(returnAction&&nowDate<windows.returnOpensAt)throw Error(`Return scanning opens at ${displayTime(windows.returnOpensAt)}.`);
 if(returnAction&&nowDate>windows.returnClosesAt)throw Error(windows.isOvernight?'Overnight return scanning closed at 08:30 AM.':'Return scanning is allowed only until 30 minutes after the approved return time.');
 const lat=typeof b.latitude==='number'?b.latitude:NaN,lon=typeof b.longitude==='number'?b.longitude:NaN,centerLat=process.env.CAMPUS_GEOFENCE_LAT?.trim()?Number(process.env.CAMPUS_GEOFENCE_LAT):NaN,centerLon=process.env.CAMPUS_GEOFENCE_LON?.trim()?Number(process.env.CAMPUS_GEOFENCE_LON):NaN,radius=Number(process.env.CAMPUS_GEOFENCE_RADIUS_M||5);
 if(Number.isFinite(centerLat)&&Number.isFinite(centerLon)){if(!Number.isFinite(lat)||!Number.isFinite(lon)||lat < -90||lat > 90||lon < -180||lon > 180)throw Error('A valid GPS location is required for gate pass verification. Allow location access and try again.');const rad=x=>x*Math.PI/180;const dLat=rad(lat-centerLat),dLon=rad(lon-centerLon);const a=Math.sin(dLat/2)**2+Math.cos(rad(centerLat))*Math.cos(rad(lat))*Math.sin(dLon/2)**2;const distance=6371000*2*Math.atan2(Math.sqrt(a),Math.sqrt(1-a));if(distance>radius)throw Error(`Outside campus geofence (${Math.round(distance)}m away; allowed ${radius}m)`);}
 const key=returnAction?'return_verified_at':exitAction?'exit_verified_at':'entry_verified_at';if(returnAction&&!r.exit_verified_at)throw Error('Campus exit must be recorded before return');
 const updated=await M('gate_pass_requests').findOneAndUpdate({_id:String(r._id),status:'approved',$or:[{[key]:{$exists:false}},{[key]:null}]},{$set:{[key]:nowDate.toISOString(),...(returnAction?{status:'completed'}:{})}},{returnDocument: 'after'});if(!updated)throw Error(`${action} already recorded or gate pass status changed.`);
 await M('gate_pass_verifications').create({request_id:String(r._id),verified_by:req.user.id,action,latitude:Number.isFinite(lat)?lat:null,longitude:Number.isFinite(lon)?lon:null,verification_method:Number.isFinite(centerLat)&&Number.isFinite(centerLon)?'qr+geofence':'qr',verified_at:nowDate.toISOString()});
 await M('event_notifications').create({user_id:r.student_id,title:'Gate pass movement recorded',message:`Your campus ${returnAction?'return':'exit'} was verified.`,is_read:false,created_at:nowDate.toISOString()});data={success:true,request:safe(updated),studentName:(await User.findById(r.student_id).lean())?.full_name||'Student',purpose:r.reason||'',message:`${action} verified`};break;
}
case'gate-pass-history':{
 if(req.user.role!=='security')throw Object.assign(new Error('Only Security can view gate pass history.'),{status:403});
 const records=await M('gate_pass_requests').find({}).sort({created_at:-1}).lean();const studentIds=[...new Set(records.map((item)=>item.student_id).filter(Boolean))];const departmentIds=[...new Set(records.map((item)=>item.department_id).filter(Boolean))];const students=await User.find({_id:{$in:studentIds},role:'student'}).select('_id full_name register_number shift').lean();const departments=await M('departments').find({_id:{$in:departmentIds}}).select('_id name').lean();
 data={success:true,records:records.map((item)=>({id:String(item._id),student_name:students.find((student)=>String(student._id)===String(item.student_id))?.full_name||'Student',roll_number:students.find((student)=>String(student._id)===String(item.student_id))?.register_number||'',department:departments.find((department)=>String(department._id)===String(item.department_id))?.name||'—',shift:item.shift||students.find((student)=>String(student._id)===String(item.student_id))?.shift||null,departure_at:item.departure_at,expected_return_at:item.expected_return_at,exit_verified_at:item.exit_verified_at||null,return_verified_at:item.return_verified_at||null,status:item.status,reason:item.reason||'',created_at:item.created_at||''}))};break;
}
case'event-attendance':{const action=b.action||b.operation;if(action==='issue'){if(req.user.role!=='student')throw Error('Student access required');const reg=await M('event_registrations').findById(b.registrationId);if(!reg||reg.student_id!==req.user.id)throw Error('Registration not found');const token=crypto.randomBytes(24).toString('hex');reg.attendance_token_hash=crypto.createHash('sha256').update(token).digest('hex');reg.attendance_token_expires_at=new Date(Date.now()+30*60000).toISOString();await reg.save();data={success:true,qr:{token,registrationId:String(reg._id),expiresAt:reg.attendance_token_expires_at}};}else if(action==='verify'){if(!['event_coordinator','campus_admin','super_admin'].includes(req.user.role))throw Object.assign(new Error('Only Event Coordinators and administrators can scan event attendance.'),{status:403});if(!b.eventId)throw Error('Choose an event before scanning attendance');const event=await M('events').findById(b.eventId).lean();if(!event||event.status!=='approved'||event.event_date!==new Date().toISOString().slice(0,10))throw Error('Attendance scanning is available only on the approved event date.');const hash=crypto.createHash('sha256').update(b.token||'').digest('hex');const reg=await M('event_registrations').findOne({attendance_token_hash:hash});if(!reg||new Date(reg.attendance_token_expires_at||0)<new Date())throw Error('Invalid or expired attendance QR');if(String(reg.event_id)!==String(b.eventId))throw Error('This attendance QR belongs to a different event');reg.attendance_status='present';reg.attended_at=new Date().toISOString();reg.marked_by=req.user.id;await reg.save();await M('event_notifications').create({user_id:reg.student_id,event_id:reg.event_id,title:'Event attendance recorded',message:'Your attendance has been recorded.',is_read:false,created_at:new Date().toISOString()});await logEventAction(req.user,'event_attendance_marked',reg.event_id,'Recorded event attendance',{registration_id:String(reg._id),student_id:reg.student_id,source:'qr'});data={success:true,registration:safe(reg)};}else{if(!['event_coordinator','campus_admin','super_admin'].includes(req.user.role))throw Object.assign(new Error('Only Event Coordinators and administrators can record event attendance.'),{status:403});const reg=await M('event_registrations').findById(b.registrationId);if(!reg)throw Error('Registration not found');const event=await M('events').findById(reg.event_id).lean();if(!event||event.status!=='approved'||event.event_date!==new Date().toISOString().slice(0,10))throw Error('Attendance can be recorded only on the approved event date.');reg.attendance_status='present';reg.attended_at=new Date().toISOString();reg.marked_by=req.user.id;await reg.save();await M('event_notifications').create({user_id:reg.student_id,event_id:reg.event_id,title:'Event attendance recorded',message:'Your attendance has been recorded.',is_read:false,created_at:new Date().toISOString()});await logEventAction(req.user,'event_attendance_marked',reg.event_id,'Recorded event attendance',{registration_id:String(reg._id),student_id:reg.student_id,source:'manual'});data={success:true,registration:safe(reg)};}break;}
case'review-hall-booking':{
 if(!['super_admin','campus_admin'].includes(req.user.role))throw Object.assign(new Error('Not authorized'),{status:403});
 const id=b.bookingId||b.booking_id;const r=await M('hall_bookings').findById(id);if(!r)throw Error('Booking not found');
 const decision=b.decision||b.status;if(!['approved','rejected'].includes(decision))throw Error('Decision must be approved or rejected');if(r.status!=='pending')throw Error('Only pending bookings can be reviewed');
 if(decision==='rejected'&&!String(b.reviewComment||b.comments||b.remark||'').trim())throw Error('A rejection reason is required');
 if(decision==='approved'){
  const conflict=await M('hall_bookings').findOne({_id:{$ne:String(r._id)},hall_id:r.hall_id,booking_date:r.booking_date,status:'approved',start_time:{$lt:r.end_time},end_time:{$gt:r.start_time}});
  const eventConflict=await M('events').findOne({venue_id:r.hall_id,event_date:r.booking_date,status:{$in:['approved','pending_hod','pending_admin']},start_time:{$lt:r.end_time},end_time:{$gt:r.start_time}});
  if((conflict||eventConflict)&&!(req.user.role==='super_admin'&&b.overrideConflict===true&&String(b.reviewComment||'').trim()))throw Error('This hall has an overlapping approved booking or event. Only Super Admin may intervene, with a recorded reason.');
 }
 const now=new Date().toISOString();r.status=decision;r.reviewed_by=req.user.id;r.reviewed_at=now;r.review_comment=String(b.reviewComment||b.comments||b.remark||'').trim();r.updated_at=now;await r.save();
 await M('hall_audit_logs').create({action:`booking_${decision}`,actor_id:req.user.id,actor_name:req.user.full_name||req.user.email,actor_role:req.user.role,target_id:String(r._id),summary:`${decision} booking “${r.event_name}”`,reason:r.review_comment,created_at:now});
 await M('event_notifications').create({user_id:r.requested_by,title:'Hall booking update',message:`Your hall booking was ${decision}.${r.review_comment?` Reason: ${r.review_comment}`:''}`,is_read:false,created_at:now});
 data={success:true,booking:safe(r)};break;
 }
case'manage-hall-booking':{
 if(!['super_admin','campus_admin'].includes(req.user.role))throw Object.assign(new Error('Not authorized'),{status:403});
 const r=await M('hall_bookings').findById(b.bookingId||b.booking_id);if(!r)throw Error('Booking not found');
 if(b.action!=='cancel'||!['pending','approved'].includes(r.status))throw Error('Only pending or approved bookings can be cancelled.');
 const reason=String(b.reason||'').trim();if(!reason)throw Error('A cancellation reason is required.');
 const now=new Date().toISOString();r.status='cancelled';r.reviewed_by=req.user.id;r.reviewed_at=now;r.review_comment=reason;r.updated_at=now;await r.save();
 await M('hall_audit_logs').create({action:'booking_cancelled',actor_id:req.user.id,actor_name:req.user.full_name||req.user.email,actor_role:req.user.role,target_id:String(r._id),summary:`Cancelled booking “${r.event_name}”`,reason,created_at:now});
 await M('event_notifications').create({user_id:r.requested_by,title:'Hall booking cancelled',message:`Your hall booking was cancelled. Reason: ${reason}`,is_read:false,created_at:now});data={success:true,booking:safe(r)};break;
}
case'hall-booking-settings':{
 if(req.user.role!=='super_admin')throw Object.assign(new Error('Only Super Admin can configure platform hall booking rules.'),{status:403});
 const defaults={setting_key:'platform',max_advance_days:180,max_duration_hours:8,min_notice_hours:24};
 if(b.action==='get'){data=safe(await M('hall_booking_settings').findOne({setting_key:'platform'}))||defaults;break;}
 if(b.action!=='save')throw Error('Choose get or save settings.');
 const values={};for(const key of ['max_advance_days','max_duration_hours','min_notice_hours']){const value=Number(b[key]);if(!Number.isInteger(value)||value<0||value>365)throw Error(`${key} must be a whole number from 0 to 365`);values[key]=value;}
 const saved=await M('hall_booking_settings').findOneAndUpdate({setting_key:'platform'},{$set:{...values,updated_by:req.user.id,updated_at:now},$setOnInsert:{setting_key:'platform',created_at:now}},{returnDocument: 'after',upsert:true});
 await M('hall_audit_logs').create({action:'settings_updated',actor_id:req.user.id,actor_name:req.user.full_name||req.user.email,actor_role:req.user.role,target_id:'platform',summary:'Updated hall booking rules',created_at:now});data=safe(saved);break;
}
case'latecomer-parent-followups':{
 if(req.user.role!=='hod')throw Object.assign(new Error('Only HODs can view or record parent follow-ups.'),{status:403});
 const departmentId=String(req.user.department_id||req.user.academic_department_id||'');if(!departmentId)throw Object.assign(new Error('Assign this HOD to a department first.'),{status:403});
 const indiaToday=new Date(Date.now()+330*60*1000);indiaToday.setUTCHours(0,0,0,0);indiaToday.setUTCDate(indiaToday.getUTCDate()-((indiaToday.getUTCDay()+6)%7));const weekStart=indiaToday.toISOString().slice(0,10);
 const Followup=M('latecomer_parent_followups');
 if(b.action==='list'){data=await Followup.find({department_id:departmentId,week_start:weekStart}).sort({contacted_at:-1}).lean().then(rows=>rows.map(safe));break;}
 if(b.action==='mark_meeting_done'){
  const followupId=String(b.followup_id||'');const existing=await Followup.findOne({_id:followupId,department_id:departmentId,week_start:weekStart});if(!existing)throw Error('Parent follow-up not found for this week.');if(existing.meeting_completed_at)throw Object.assign(new Error('This parent meeting is already marked complete.'),{status:409});
  const completedAt=new Date().toISOString();const saved=await Followup.findOneAndUpdate({_id:followupId,department_id:departmentId,week_start:weekStart,meeting_completed_at:{$exists:false}},{$set:{meeting_completed_at:completedAt,meeting_completed_by:req.user.id,meeting_completed_by_name:req.user.name||'HOD',updated_at:completedAt}},{returnDocument: 'after'});if(!saved)throw Object.assign(new Error('This parent meeting was already marked complete.'),{status:409});
  const admins=await User.find({role:'campus_admin',is_active:{$ne:false}}).select('_id').lean();const title=`Parent meeting completed ${followupId}`;const notifications=[];for(const admin of admins){const userId=String(admin._id);if(!await M('event_notifications').exists({user_id:userId,title}))notifications.push({user_id:userId,title:'HOD completed parent meeting',message:`${saved.student_name} (${saved.department_name||'Department'}) parent meeting was marked complete by ${req.user.name||'the HOD'} after ${saved.late_arrivals} late arrivals this week.`,is_read:false,created_at:completedAt,updated_at:completedAt});}if(notifications.length){const created=await M('event_notifications').insertMany(notifications);created.forEach(notification=>publishNotification(String(notification.user_id),safe(notification)));}data=safe(saved);break;
 }
 if(b.action!=='mark_sent')throw Error('Choose list or mark_sent for parent follow-up.');
 const studentId=String(b.student_id||'');const message=String(b.message||'').trim().slice(0,1800);if(!studentId||!message)throw Error('A student and the parent message are required.');
 const student=await User.findOne({_id:studentId,role:'student',$or:[{department_id:departmentId},{academic_department_id:departmentId}]}).select('_id full_name').lean();if(!student)throw Object.assign(new Error('This student is not in your department.'),{status:403});const department=await M('departments').findById(departmentId).select('name').lean();
 const from=new Date(`${weekStart}T00:00:00+05:30`).toISOString();const next=new Date(new Date(from).getTime()+7*86400000).toISOString();const lateArrivals=await M('latecomer_records').countDocuments({student_id:studentId,arrival_at:{$gte:from,$lt:next}});const setting=await M('latecomer_settings').findOne({setting_key:'campus'}).lean();const threshold=Number(setting?.weekly_threshold||4);if(lateArrivals<threshold)throw new Error(`This student has not reached this week's follow-up threshold (${threshold}).`);
 try{data=safe(await Followup.create({student_id:studentId,department_id:departmentId,department_name:department?.name||'',week_start:weekStart,student_name:student.full_name||'Student',late_arrivals:lateArrivals,message,contacted_by:req.user.id,contacted_by_name:req.user.name||'HOD',contacted_at:now,created_at:now,updated_at:now}));}catch(error){if(error?.code===11000)throw Object.assign(new Error('Parent contact has already been recorded for this student this week.'),{status:409});throw error;}const reminder=await M('event_notifications').findOneAndUpdate({user_id:req.user.id,title:`Weekly late-arrival concern ${studentId} ${weekStart}`},{$set:{is_read:true,read_at:now,updated_at:now}},{returnDocument: 'after'});if(reminder)publishNotification(String(reminder.user_id),safe(reminder));
 break;
}
case'latecomer-threshold-proposal':{
 if(!['staff','security'].includes(u.role))throw Object.assign(new Error('Only Staff and Security can record late arrivals.'),{status:403});
 const student=await User.findById(p.studentId).lean();
 if(!student||student.role!=='student')throw Error('Student record not found.');
 const indiaNow=new Date(Date.now()+330*60*1000);indiaNow.setUTCHours(0,0,0,0);indiaNow.setUTCDate(indiaNow.getUTCDate()-((indiaNow.getUTCDay()+6)%7));
 const weekStart=new Date(indiaNow.getTime()-330*60*1000).toISOString();
 const settings=await M('latecomer_settings').findOne({setting_key:'campus'}).lean();const threshold=Number(settings?.weekly_threshold||4);
 const count=await M('latecomer_records').countDocuments({student_id:String(student._id),arrival_at:{$gte:weekStart}});
 if(count<threshold){data={success:true,notified:false,count,threshold};break;}
 const departmentId=student.department_id||student.academic_department_id;
 if(!departmentId){data={success:true,notified:false,count,warning:'The student has no assigned department, so no HOD could be notified.'};break;}
 const hods=await User.find({role:'hod',is_active:{$ne:false},$or:[{department_id:String(departmentId)},{academic_department_id:String(departmentId)}]}).select('_id').lean();
 const weekLabel=indiaNow.toISOString().slice(0,10);
 const title=`Weekly late-arrival concern ${String(student._id)} ${weekLabel}`;
 const message=`${student.full_name||'A student'} (${student._id}) recorded ${count} late arrivals, reaching the campus threshold of ${threshold}, during the week starting ${weekLabel}. Please review the Weekly Latecomer Review and decide whether to contact the parent or guardian.`;
 let notified=0;
 for(const hod of hods){const userId=String(hod._id);if(await M('event_notifications').exists({user_id:userId,title}))continue;await M('event_notifications').create({user_id:userId,title,message,is_read:false,created_at:now});notified++;}
 data={success:true,notified:notified>0,count,threshold,hodCount:hods.length};break;
 }
case'latecomer-admin-settings':{
 if(!['campus_admin','super_admin','hod'].includes(req.user.role))throw Object.assign(new Error('Campus administrator or HOD access required.'),{status:403});
 const Model=M('latecomer_settings');
 if(b.action==='get'){data=safe(await Model.findOne({setting_key:'campus'}))||{weekly_threshold:4};break;}
 if(b.action!=='save'||req.user.role!=='campus_admin')throw Object.assign(new Error('Only Campus Admin can update late-arrival thresholds.'),{status:403});
 const weeklyThreshold=Number(b.weekly_threshold);if(!Number.isInteger(weeklyThreshold)||weeklyThreshold<1||weeklyThreshold>20)throw Error('Threshold must be a whole number from 1 to 20.');
 const saved=await Model.findOneAndUpdate({setting_key:'campus'},{$set:{weekly_threshold:weeklyThreshold,updated_by:req.user.id,updated_at:now},$setOnInsert:{setting_key:'campus',created_at:now}},{returnDocument: 'after',upsert:true});
 data=safe(saved);break;
}
case'notify-latecomer-hods':{
 if(req.user.role!=='campus_admin')throw Object.assign(new Error('Only Campus Admin can send HOD notifications.'),{status:403});
 const threshold=Number(b.threshold);if(!Number.isInteger(threshold)||threshold<1||threshold>20)throw Error('Invalid late-arrival threshold.');
 const start=new Date(b.from),end=new Date(b.to);if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||start>=end)throw Error('Choose a valid reporting period.');
 const from=start.toISOString(),to=end.toISOString();
 const records=await M('latecomer_records').find({arrival_at:{$gte:from,$lt:to}}).select('student_id department_id').lean();
 const counts=new Map();for(const record of records){if(!record.student_id)continue;const id=String(record.student_id);const entry=counts.get(id)||{count:0,departmentId:record.department_id||null};entry.count++;entry.departmentId=entry.departmentId||record.department_id||null;counts.set(id,entry);}
 const qualified=[...counts].filter(([,entry])=>entry.count>=threshold);const ids=qualified.map(([id])=>id);
 const students=ids.length?await User.find({_id:{$in:ids}}).select('_id full_name department_id academic_department_id').lean():[];
 const studentById=new Map(students.map(student=>[String(student._id),student]));
 const departmentIds=new Set();for(const [studentId,entry] of qualified){const student=studentById.get(studentId);const departmentId=student?.department_id||student?.academic_department_id||entry.departmentId;if(departmentId)departmentIds.add(String(departmentId));}
 const hods=departmentIds.size?await User.find({role:'hod',is_active:{$ne:false},$or:[{department_id:{$in:[...departmentIds]}},{academic_department_id:{$in:[...departmentIds]}}]}).select('_id department_id academic_department_id').lean():[];
 const notifications=[];let studentsWithoutDepartment=0,studentsWithoutHod=0,alreadyNotified=0;
 for(const [studentId,entry] of qualified){const student=studentById.get(studentId);if(!student)continue;const departmentId=String(student.department_id||student.academic_department_id||entry.departmentId||'');if(!departmentId){studentsWithoutDepartment++;continue;}const departmentHods=hods.filter(hod=>String(hod.department_id||hod.academic_department_id||'')===departmentId||String(hod.academic_department_id||'')===departmentId||String(hod.department_id||'')===departmentId);if(!departmentHods.length){studentsWithoutHod++;continue;}
  const studentName=student.full_name||'A student';const periodLabel=`${from.slice(0,10)} to ${to.slice(0,10)}`;const title=`Recurring late-arrival alert (${from.slice(0,10)})`;const message=`${studentName} has ${entry.count} late arrivals during ${periodLabel}, crossing the Campus Admin threshold of ${threshold}. Please review and follow up.`;
  for(const hod of departmentHods){const userId=String(hod._id);if(await M('event_notifications').exists({user_id:userId,title,message})){alreadyNotified++;continue;}notifications.push({user_id:userId,title,message,is_read:false,created_at:now});}
 }
 if(notifications.length)await M('event_notifications').insertMany(notifications);
 const warning=notifications.length||alreadyNotified?undefined:qualified.length?'No notifications were sent. Check that qualifying students have a department and an active HOD assigned.':'No students crossed the threshold during the selected period.';
 data={success:true,studentsCrossingThreshold:qualified.length,notificationsSent:notifications.length,alreadyNotified,studentsWithoutDepartment,studentsWithoutHod,warning};break;
}
case'classify-weekly-latecomers':{
 if(req.user.role!=='hod')throw Object.assign(new Error('Only HODs can prepare parent-contact proposals.'),{status:403});
 if(b.action==='leave-parent-message'){
  const departmentId=String(req.user.department_id||req.user.academic_department_id||'');
  if(!departmentId)throw Object.assign(new Error('Assign this HOD to a department first.'),{status:403});
  const application=await M('leave_applications').findOne({
   _id:String(b.applicationId||''),department_id:departmentId,applicant_role:'student',
   status:'pending',current_stage:'hod',duration_days:{$gt:2},
  }).lean();
  if(!application)throw Object.assign(new Error('This extended leave request is not available for parent-message preparation.'),{status:403});
  const studentName=String(application.applicant_name||'the student').slice(0,100);
  const details={studentName,startDate:application.start_date,endDate:application.end_date,durationDays:application.duration_days,reason:String(application.reason||'').slice(0,1000)};
  const fallback=`Dear Parent/Guardian of ${studentName},\n\nI hope you are well. We are writing regarding ${studentName}'s leave request from ${details.startDate} to ${details.endDate} (${details.durationDays} days). The reason provided is: ${details.reason}\n\nIf you have any concerns or would like to discuss how we can support ${studentName}, please contact the Head of Department. Thank you for your understanding.\n\nBest regards,\nHead of Department`;
  try{
   const result=await generateAI({
    system:'Write a short, respectful, supportive message to the parent or guardian about the supplied student leave request. Use only the supplied dates, duration and reason. Do not blame, threaten, invent context, imply the leave was approved, or claim anyone has already been contacted. Invite the parent to discuss any concerns with the HOD. Return JSON only as {"message": string}.',
    prompt:JSON.stringify(details),json:true,maxChars:1800,maxOutputTokens:350,
   });
   const message=String(JSON.parse(result.content)?.message||'').trim();
   data={success:true,provider:result.provider,message:message.slice(0,1800)||fallback};
  }catch(aiError){
   data={success:true,provider:'rules-fallback',message:fallback,warning:aiError instanceof Error?'AI unavailable; a standard message was prepared.':'AI unavailable; a standard message was prepared.'};
  }
  break;
 }
 const campusThreshold=Number((await M('latecomer_settings').findOne({setting_key:'campus'}).lean())?.weekly_threshold||3);
 const students=(Array.isArray(b.students)?b.students:[]).slice(0,100).map((item,index)=>({index,count:Math.max(0,Math.floor(Number(item?.count)||0)),studentName:String(item?.studentName||'the student').trim().slice(0,100),departmentName:String(item?.departmentName||'your department').trim().slice(0,100)}));
 if(!students.length){data={success:true,classifications:[],provider:'rules'};break;}
 const parentMessage=(item)=>`Dear Parent/Guardian of ${item.studentName},\n\nI hope you are well. Our attendance records show that ${item.studentName} has arrived late to college ${item.count} times this week. We would like to discuss this concern with you and understand how we can support ${item.studentName}.\n\nYour attendance at an in-person meeting with the Head of Department is required. The HOD will contact you to arrange a suitable meeting time. We appreciate your cooperation and partnership in supporting ${item.studentName}.\n\nBest regards,\n${item.studentName}`;
 const makeFallback=()=>students.map(item=>({index:item.index,classification:item.count>=campusThreshold?'parent_concern':'monitor',rationale:item.count>=campusThreshold?`The campus threshold of ${campusThreshold} late arrivals was reached this week.`:'Continue monitoring this student’s arrival pattern.',parentContactMessage:item.count>=campusThreshold?parentMessage(item):null}));
 try{
  const result=await generateAI({system:`Review weekly student late-arrival counts. The current configurable concern threshold is ${campusThreshold}; classify parent_concern when count is at least this threshold. Return JSON only as {"classifications":[{"index":number,"classification":"monitor"|"parent_concern","rationale":string,"parentContactMessage":string|null}]}. For parent_concern, write a brief, respectful, supportive, ready-to-copy message addressed to the parent/guardian. Say that a meeting in person with the HOD is mandatory and the HOD will contact them to arrange a suitable time. Describe the student as arriving late to college, not late to class. Do not blame, threaten, invent reasons, or claim anyone has already been contacted. End with "Best regards," followed by the student's name. Do not use school-name placeholders. For monitor, parentContactMessage must be null. This is a HOD-reviewed proposal only.`,prompt:JSON.stringify({students}),json:true,maxChars:6000,maxOutputTokens:900});
  const parsed=JSON.parse(result.content);const byIndex=new Map((Array.isArray(parsed.classifications)?parsed.classifications:[]).map(item=>[Number(item.index),item]));
  data={success:true,provider:result.provider,classifications:students.map(item=>{const ai=byIndex.get(item.index);const concern=item.count>=campusThreshold;let message=typeof ai?.parentContactMessage==='string'&&ai.parentContactMessage.trim()?ai.parentContactMessage.trim():parentMessage(item);if(concern){message=message.replace(/please feel free to[^.\n]*(?:discuss|contact|reach)[^.\n]*\.?/gi,'').replace(/please contact the .*? at your convenience\.?/gi,'').replace(/\b(?:late for|late to) class\b/gi,'late to college').replace(/\[(?:your school'?s name|student'?s name)\]/gi,item.studentName).trim().replace(/\n*best regards,[\s\S]*$/i,'').slice(0,1200);message+=`\n\nYour attendance at an in-person meeting with the HOD is mandatory. The HOD will contact you to arrange a suitable meeting time.\n\nBest regards,\n${item.studentName}`;}return {index:item.index,classification:concern?'parent_concern':'monitor',rationale:typeof ai?.rationale==='string'?ai.rationale.slice(0,240):(concern?`The campus threshold of ${campusThreshold} late arrivals was reached this week. HOD review is recommended.`:'Continue monitoring this student’s arrival pattern.'),parentContactMessage:concern?message.slice(0,1800):null};})};
 }catch(error){data={success:true,provider:'rules-fallback',classifications:makeFallback(),warning:error instanceof Error?error.message:'AI classification unavailable; threshold rules used.'};}
 break;
}
case'classify-complaint':{const title=String(b.title||'').slice(0,180),description=String(b.description||'').slice(0,900);try{const result=await generateAI({system:'You classify campus complaints. Return JSON only with category, priority, department, summary, priorityReason, aiPriorityReason. Priority must be Low, Medium, High or Urgent. Suggest only; human review is required.',prompt:JSON.stringify({title,description,location:b.location,existingCategory:b.category}),json:true,maxChars:1800});data={success:true,analysis:{...JSON.parse(result.content),aiSummary:JSON.parse(result.content).summary,provider:result.provider}};}catch(err){const text=`${title} ${description}`.toLowerCase();const priority=/fire|shock|electric|injury|danger|urgent|water leak|security/.test(text)?'Urgent':/broken|damage|not working|failure|leak/.test(text)?'High':'Medium';const category=/wifi|internet|network/.test(text)?'Wi-Fi':/water/.test(text)?'Drinking Water':/washroom|toilet/.test(text)?'Washroom':/projector|smart board|classroom/.test(text)?'Classroom':b.category||'Other';data={success:true,analysis:{category,summary:description.slice(0,240)||title,priority,department:'Manual assignment required',aiSummary:description.slice(0,240)||title,aiPriorityReason:'AI provider unavailable; deterministic keyword fallback used.',priorityReason:'Fallback classification. Please review manually.',provider:'rules-fallback'}};}break;}
case'suggest-complaint-groups':{if(!['super_admin','campus_admin','hod'].includes(req.user.role))throw Error('Admin access required');const rows=await M('complaints').find({status:{$ne:'Resolved'},...(req.user.role==='hod'?{department_id:req.user.department_id||req.user.academic_department_id||'__no_department__'}:{})}).lean();const buckets=new Map();for(const c of rows){const key=`${c.category||'Other'}::${String(c.location||'').toLowerCase()}`;if(!buckets.has(key))buckets.set(key,[]);buckets.get(key).push(c);}const suggestedGroups=[...buckets.entries()].filter(([,v])=>v.length>1).map(([key,v])=>({groupId:key,complaintIds:v.map(x=>String(x._id)),complaintCodes:v.map(x=>x.code||String(x._id).slice(-6)),reason:`Similar category and location: ${key.replace('::',' at ')}`,count:v.length}));for(const group of suggestedGroups){await M('complaints').updateMany({_id:{$in:group.complaintIds}},{$set:{similarity_group:group.groupId,similarity_status:'suggested',similarity_reason:group.reason}});}data={success:true,suggestedGroups};break;}
case'solvix-orchestrator':{if(!['super_admin','campus_admin','hod'].includes(req.user.role))throw Error('Admin access required');const task=String(b.task||'analysis').slice(0,80);const result=await generateAI({system:'You are VaishnavOne campus operations AI. Return JSON only. Analyze only supplied context and do not invent facts.',prompt:JSON.stringify({task,context:b}).slice(0,2200),json:true,maxChars:2400});data={success:true,task,provider:result.provider,result:JSON.parse(result.content)};break;}
default:throw Object.assign(new Error(`Function ${req.params.name} is not implemented`),{status:501});}
res.json({data});}catch(e){res.status(e.status||400).json({success:false,error:e.message});}});
export default router;
