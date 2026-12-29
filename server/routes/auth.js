import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { createHash, randomBytes } from 'node:crypto';
import User from '../models/User.js';
import { modelFor } from '../models/Record.js';
import { authenticate, allow } from '../middleware/auth.js';
import { isEmailConfigured, sendPasswordResetEmail } from '../services/email.js';
const router=Router();
const tokenFor=u=>jwt.sign({sub:String(u._id),role:u.role},process.env.JWT_SECRET,{expiresIn:process.env.JWT_EXPIRES_IN||'7d'});
const safe=u=>({id:String(u._id),email:u.email,full_name:u.full_name,role:u.role,department_id:u.department_id,academic_department_id:u.academic_department_id,canteen_outlet_id:u.canteen_outlet_id||null,register_number:u.register_number||null,employee_id:u.employee_id||null,personal_email:u.personal_email||null,phone_number:u.phone_number||null,designation:u.designation||null,notification_preferences:u.notification_preferences||{in_app_enabled:true,email_enabled:false},academic_year:u.academic_year||null,academic_program:u.academic_program||null,section:u.section||null,shift:u.shift||null,is_active:u.is_active,created_at:u.created_at||null,last_login_at:u.last_login_at||null,login_history:Array.isArray(u.login_history)?u.login_history.slice(-10).reverse():[],security_activity_history:Array.isArray(u.security_activity_history)?u.security_activity_history.slice(-20).reverse():[]});
function passwordResetUrl(token){
 const candidates=[...String(process.env.CLIENT_ORIGIN||'').split(','),process.env.APP_URL].map(value=>String(value||'').trim()).filter(Boolean);
 const urls=candidates.flatMap(value=>{try{return [new URL(value)];}catch{return [];}});
 const isLocal=url=>['localhost','::1','[::1]'].includes(url.hostname)||url.hostname.startsWith('127.')||url.hostname.endsWith('.localhost');
 const url=process.env.NODE_ENV==='production'?urls.find(candidate=>!isLocal(candidate)):urls[0];
 if(!url)throw new Error('Set CLIENT_ORIGIN or APP_URL to the deployed frontend URL for password reset emails.');
 url.searchParams.set('resetToken',token);
 return url.toString();
}
router.get('/departments',async(_req,res)=>{try{const rows=await modelFor('departments').find({is_active:{$ne:false}}).select('name code').sort({name:1}).lean();res.json({data:rows.map(x=>({id:String(x._id),name:x.name,code:x.code}))});}catch(e){res.status(500).json({error:'Unable to load campus departments'});}});
router.post('/signup',(_req,res)=>res.status(403).json({error:'Student self-registration is disabled. Contact your campus administrator for an account.'}));
const resetRequestAttempts=new Map();
function allowPasswordResetRequest(email){
 const now=Date.now(),key=createHash('sha256').update(email).digest('hex'),attempt=resetRequestAttempts.get(key);
 if(attempt&&attempt.expiresAt>now&&attempt.count>=5)return false;
 resetRequestAttempts.set(key,attempt&&attempt.expiresAt>now?{count:attempt.count+1,expiresAt:attempt.expiresAt}:{count:1,expiresAt:now+15*60*1000});
 if(resetRequestAttempts.size>10000)for(const [entryKey,value] of resetRequestAttempts)if(value.expiresAt<=now)resetRequestAttempts.delete(entryKey);
 return true;
}
router.post('/forgot-password',async(req,res)=>{
 const email=String(req.body?.email||'').trim().toLowerCase();
 if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).json({error:'Enter a valid email address.'});
 if(!isEmailConfigured())return res.status(503).json({error:'Password reset is unavailable until your campus administrator configures SMTP_HOST, SMTP_USER, SMTP_PASS, and SMTP_FROM on the server.'});
 if(!allowPasswordResetRequest(email))return res.status(429).json({error:'Too many password reset requests. Please try again later.'});
 const responseMessage='If an active account exists for that email, a password reset link will be sent.';
 try{
  const domain=String(process.env.CAMPUS_EMAIL_DOMAIN||'').trim().toLowerCase().replace(/^@/,'');
  if(domain&&!email.endsWith(`@${domain}`))return res.status(202).json({message:responseMessage});
  const user=await User.findOne({email,is_active:{$ne:false}});
  if(!user)return res.status(202).json({message:responseMessage});
  const token=randomBytes(32).toString('hex'),now=new Date();
  const tokenHash=createHash('sha256').update(token).digest('hex');
  const resetUrl=passwordResetUrl(token);
  await User.updateOne({_id:user._id},{$set:{password_reset_token_hash:tokenHash,password_reset_expires_at:new Date(now.getTime()+30*60*1000)}});
  try{
   await sendPasswordResetEmail({to:user.email,resetUrl});
  }catch(error){
   await User.updateOne({_id:user._id,password_reset_token_hash:tokenHash},{$unset:{password_reset_token_hash:1,password_reset_expires_at:1}});
   console.error('Password reset email delivery failed:',error instanceof Error?error.message:'Unknown email delivery error');
  }
  return res.status(202).json({message:responseMessage});
 }catch(error){
  console.error('Password reset request failed:',error instanceof Error?error.message:'Unknown password reset error');
  return res.status(500).json({error:'Unable to process the password reset request.'});
 }
});
router.post('/reset-password',async(req,res)=>{
 const token=String(req.body?.token||''),password=String(req.body?.password||'');
 if(!/^[a-f0-9]{64}$/i.test(token))return res.status(400).json({error:'This password reset link is invalid or expired.'});
 if(password.length<8||password.length>128)return res.status(400).json({error:'Password must be 8 to 128 characters long.'});
 try{
  const tokenHash=createHash('sha256').update(token).digest('hex'),now=new Date();
  const user=await User.findOneAndUpdate(
   {password_reset_token_hash:tokenHash,password_reset_expires_at:{$gt:now},is_active:{$ne:false}},
   {$set:{password_hash:await bcrypt.hash(password,12),updated_at:now.toISOString()},$unset:{password_reset_token_hash:1,password_reset_expires_at:1}},
   {new:true},
  ).select('_id');
  if(!user)return res.status(400).json({error:'This password reset link is invalid or expired.'});
  return res.json({success:true});
 }catch(error){
  console.error('Password reset failed:',error instanceof Error?error.message:'Unknown password reset error');
  return res.status(500).json({error:'Unable to reset your password.'});
 }
});
router.post('/login',async(req,res)=>{try{const user=await User.findOne({email:String(req.body.email||'').toLowerCase().trim()}).select('+password_hash');if(!user||!user.is_active||!(await bcrypt.compare(req.body.password||'',user.password_hash)))return res.status(401).json({error:'Invalid email or password'});const now=new Date().toISOString();const loginEntry={logged_in_at:now,user_agent:String(req.get('user-agent')||'').slice(0,200)};user.last_login_at=now;user.login_history=[...(user.login_history||[]),loginEntry].slice(-10);await user.save();res.json({user:safe(user),session:{access_token:tokenFor(user)}});}catch(e){res.status(500).json({error:e.message});}});
router.get('/me',authenticate,async(req,res)=>{const user=await User.findById(req.user.id);res.json({user:safe(user)});});
router.patch('/me/profile',authenticate,async(req,res)=>{try{
 const updates={};
 if(req.body.full_name!==undefined){const name=String(req.body.full_name).trim();if(name.length<2||name.length>120)return res.status(400).json({error:'Full name must be 2 to 120 characters.'});updates.full_name=name;}
 if(req.body.personal_email!==undefined){const email=String(req.body.personal_email||'').trim().toLowerCase();if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return res.status(400).json({error:'Enter a valid personal email address.'});updates.personal_email=email||null;}
 if(req.body.phone_number!==undefined){const phone=String(req.body.phone_number||'').trim();if(phone.length>30)return res.status(400).json({error:'Contact number must be 30 characters or fewer.'});updates.phone_number=phone||null;}
 if(req.body.designation!==undefined){const designation=String(req.body.designation||'').trim();if(designation.length>120)return res.status(400).json({error:'Designation must be 120 characters or fewer.'});updates.designation=designation||null;}
 if(req.body.notification_preferences!==undefined){const prefs=req.body.notification_preferences,keys=['in_app_enabled','email_enabled','work_assignment_enabled','new_order_enabled','book_return_enabled','overdue_enabled','gate_pass_enabled','latecomer_enabled','authorization_enabled'];if(!prefs||typeof prefs!=='object'||Array.isArray(prefs))return res.status(400).json({error:'Notification preferences must be an object.'});for(const key of keys)if(prefs[key]!==undefined&&typeof prefs[key]!=='boolean')return res.status(400).json({error:'Notification preferences must be enabled or disabled.'});const existing=await User.findById(req.user.id).select('notification_preferences');updates.notification_preferences={in_app_enabled:true,email_enabled:false,...(existing?.notification_preferences||{}),...Object.fromEntries(keys.filter(key=>prefs[key]!==undefined).map(key=>[key,prefs[key]]))};}
 if(!Object.keys(updates).length)return res.status(400).json({error:'No profile changes were provided.'});
 const now=new Date().toISOString();updates.updated_at=now;
 const user=await User.findByIdAndUpdate(req.user.id,{$set:updates,$push:{security_activity_history:{$each:[{action:'Profile or notification settings updated',created_at:now}],$slice:-20}}},{new:true,runValidators:true});
 if(!user)return res.status(404).json({error:'Account not found.'});
 res.json({user:safe(user)});
 }catch(e){res.status(400).json({error:e.message});}});
router.patch('/me/password',authenticate,async(req,res)=>{try{
 const current=String(req.body.current_password||''),next=String(req.body.new_password||'');
 if(next.length<8)return res.status(400).json({error:'New password must contain at least 8 characters.'});
 const user=await User.findById(req.user.id).select('+password_hash');
 if(!user||!await bcrypt.compare(current,user.password_hash))return res.status(400).json({error:'Current password is incorrect.'});
 if(await bcrypt.compare(next,user.password_hash))return res.status(400).json({error:'Choose a password different from your current password.'});
 user.password_hash=await bcrypt.hash(next,12);user.updated_at=new Date().toISOString();user.security_activity_history=[...(user.security_activity_history||[]),{action:'Password changed',created_at:user.updated_at}].slice(-20);await user.save();
 res.json({success:true});
 }catch(e){res.status(400).json({error:e.message});}});
router.post('/users',authenticate,allow('super_admin','campus_admin'),async(req,res)=>{try{const {name,full_name,email,password,role,department_id,academic_department_id,register_number,academic_year,academic_program,section,shift,canteen_outlet_id}=req.body;if(!email||!password||!role||!(name||full_name))return res.status(400).json({error:'Name, email, password and role are required'});const allowed=['super_admin','campus_admin','hod','staff','student','security','maintenance','event_coordinator','apollo_caretaker','librarian','canteen_staff'];if(!allowed.includes(role))return res.status(400).json({error:'Invalid role'});if(role==='apollo_caretaker'&&req.user.role!=='super_admin')return res.status(403).json({error:'Only a Super Admin can provision an Apollo Caretaker account.'});if(role==='librarian'&&req.user.role!=='super_admin')return res.status(403).json({error:'Only a Super Admin can provision a Librarian account.'});if(role==='canteen_staff'&&req.user.role!=='super_admin')return res.status(403).json({error:'Only a Super Admin can provision Canteen Billing Staff.'});if(req.user.role==='campus_admin'&&role==='super_admin')return res.status(403).json({error:'Campus administrators cannot create super admins'});if(['hod','staff','student','maintenance','event_coordinator'].includes(role)&&!department_id&&!academic_department_id)return res.status(400).json({error:'Select a department for this role'});if(role==='canteen_staff'&&(!canteen_outlet_id||!await modelFor('canteen_outlets').exists({slug:canteen_outlet_id,is_active:true})))return res.status(400).json({error:'Select an active canteen outlet for this account.'});const deptId=department_id||academic_department_id;if(deptId&&!await modelFor('departments').exists({_id:deptId}))return res.status(400).json({error:'Selected department does not exist'});const u=await User.create({full_name:name||full_name,email:email.toLowerCase(),password_hash:await bcrypt.hash(password,12),role,canteen_outlet_id:role==='canteen_staff'?canteen_outlet_id:null,department_id:deptId||null,academic_department_id:academic_department_id||deptId||null,register_number:register_number||null,academic_year:academic_year||null,academic_program:academic_program||null,section:section||null,shift:role==="student"&&["shift_1","shift_2"].includes(shift)?shift:null});res.status(201).json({user:safe(u)});}catch(e){res.status(400).json({error:e.code===11000?'Email already exists':e.message});}});
router.patch('/users/:id',authenticate,allow('super_admin','campus_admin'),async(req,res)=>{try{
 const updates={};for(const k of ['full_name','role','canteen_outlet_id','department_id','academic_department_id','is_active','register_number','academic_year','academic_program','section'])if(req.body[k]!==undefined)updates[k]=req.body[k];
 if(updates.role&&!['super_admin','campus_admin','hod','staff','student','security','maintenance','event_coordinator','apollo_caretaker','librarian','canteen_staff'].includes(updates.role))return res.status(400).json({error:'Invalid role'});
 if(updates.role==='apollo_caretaker'&&req.user.role!=='super_admin')return res.status(403).json({error:'Only a Super Admin can assign Apollo Caretaker role.'});
 if(updates.role==='librarian'&&req.user.role!=='super_admin')return res.status(403).json({error:'Only a Super Admin can assign the Librarian role.'});
 if(updates.role==='canteen_staff'&&req.user.role!=='super_admin')return res.status(403).json({error:'Only a Super Admin can assign Canteen Billing Staff.'});
 if(req.user.role==='campus_admin'&&updates.role==='super_admin')return res.status(403).json({error:'Campus administrators cannot assign Super Admin role'});
 const existing=await User.findById(req.params.id);if(!existing)return res.status(404).json({error:'User not found'});
 const role=updates.role||existing.role, departmentId=updates.department_id!==undefined?updates.department_id:(updates.academic_department_id!==undefined?updates.academic_department_id:existing.department_id||existing.academic_department_id);
 if(['hod','staff','student','maintenance','event_coordinator'].includes(role)&&!departmentId)return res.status(400).json({error:'A department is required for this role'});
 if(departmentId&&!await modelFor('departments').exists({_id:departmentId,is_active:{$ne:false}}))return res.status(400).json({error:'Selected department does not exist or is inactive'});
 if(updates.department_id!==undefined&&updates.academic_department_id===undefined)updates.academic_department_id=updates.department_id;
 if(updates.academic_department_id!==undefined&&updates.department_id===undefined)updates.department_id=updates.academic_department_id;
 if(req.body.password){if(String(req.body.password).length<8)return res.status(400).json({error:'Password must contain at least 8 characters'});updates.password_hash=await bcrypt.hash(req.body.password,12);}
 const u=await User.findByIdAndUpdate(req.params.id,updates,{new:true,runValidators:true});res.json({user:safe(u)});
 }catch(e){res.status(400).json({error:e.message});}});
export default router;
