import { modelFor } from '../models/Record.js';

const rules = {
  profiles: { read: ['super_admin','campus_admin','hod','staff','student','security','maintenance','event_coordinator'], write: ['super_admin','campus_admin'] },
  departments: { read: ['super_admin','campus_admin','hod','staff','student','security','maintenance','event_coordinator'], write: ['super_admin','campus_admin'] },
  official_information: { read: ['super_admin','campus_admin','hod','staff','student','security','maintenance','event_coordinator','canteen_staff','librarian','apollo_caretaker'], write: ['super_admin','campus_admin','hod'] },
  academic_departments: { read: ['super_admin','campus_admin','hod','staff','student'], write: ['super_admin','campus_admin'] },
  complaints: { read: ['super_admin','campus_admin','hod','staff','student','maintenance'], write: ['super_admin','campus_admin','hod','staff','student','maintenance'] },
  anonymous_feedback: { read: ['super_admin','campus_admin','hod'], write: ['student'] },
  student_suggestions: { read: ['super_admin','campus_admin','hod','student'], write: ['student'] },
  classrooms: { read: ['super_admin','campus_admin','hod','staff'], write: ['super_admin','campus_admin'] },
  campus_halls: { read: ['super_admin','campus_admin','hod','staff','student','event_coordinator'], write: ['super_admin','campus_admin'] },
  hall_bookings: { read: ['super_admin','campus_admin','hod','staff','student','event_coordinator'], write: ['super_admin','campus_admin','hod','staff','event_coordinator'] },
  hall_booking_settings: { read: ['super_admin'], write: ['super_admin'] },
  hall_audit_logs: { read: ['super_admin'], write: [] },
  latecomer_records: { read: ['super_admin','campus_admin','hod','staff','student','security'], write: ['hod','staff','security'] },
  gate_pass_requests: { read: ['super_admin','campus_admin','hod','staff','student','security'], write: ['super_admin','campus_admin','hod','student','security'] },
  gate_pass_verifications: { read: ['super_admin','campus_admin','hod','student','security'], write: ['super_admin','campus_admin','security'] },
  events: { read: ['super_admin','campus_admin','hod','staff','student','event_coordinator'], write: ['super_admin','campus_admin','hod','staff','event_coordinator'] },
  event_approvals: { read: ['super_admin','campus_admin','hod','staff','student','event_coordinator'], write: ['super_admin','campus_admin'] },
  event_registrations: { read: ['super_admin','campus_admin','hod','staff','student','event_coordinator'], write: ['super_admin','campus_admin','hod','staff','student','event_coordinator'] },
  event_team_members: { read: ['super_admin','campus_admin','hod','staff','student','event_coordinator'], write: ['super_admin','campus_admin','staff','student','event_coordinator'] },
  event_feedback: { read: ['super_admin','campus_admin','hod','staff','student','event_coordinator'], write: ['super_admin','campus_admin','student'] },
  event_notifications: { read: ['super_admin','campus_admin','hod','staff','student','security','maintenance','event_coordinator','librarian','canteen_staff'], write: ['super_admin','campus_admin','hod','staff','student','security','maintenance','event_coordinator','librarian','canteen_staff'] },
  complaint_attachments: { read: ['super_admin','campus_admin','hod','staff','student','maintenance'], write: ['super_admin','campus_admin','hod','staff','student','maintenance'] },
  resolution_verifications: { read: ['super_admin','campus_admin','hod','staff','student','maintenance'], write: ['super_admin','campus_admin','hod','staff','student','maintenance'] },
  representation_approvals: { read: ['super_admin','campus_admin','hod','staff'], write: ['super_admin','campus_admin','hod','staff'] },
  representation_dispatches: { read: ['super_admin','campus_admin','hod','staff'], write: ['super_admin','campus_admin','hod','staff'] },
  authority_responses: { read: ['super_admin','campus_admin','hod','staff'], write: ['super_admin','campus_admin','hod','staff'] },
  agent_runs: { read: ['super_admin','campus_admin','hod'], write: ['super_admin','campus_admin'] },
  agent_steps: { read: ['super_admin','campus_admin','hod'], write: ['super_admin','campus_admin'] },
};
export async function authorizeCollection(req,res,next) {
 const policy=rules[req.params.collection];
 if(!policy) return res.status(404).json({error:'Unknown collection'});
 const method=req.method==='GET'?'read':'write';
 if(!(policy[method]||[]).includes(req.user.role)) return res.status(403).json({error:'Role is not permitted to access this resource'});
 if(req.params.collection==='classrooms'&&req.user.role==='campus_admin'){
  try{
   const settings=await modelFor('classroom_settings').findOne({setting_key:'platform'}).lean();
   const key=method==='read'?'view_all':'manage_inventory';
   if(settings?.settings?.campus_admin_permissions?.[key]===false)return res.status(403).json({error:'Super Admin has not granted this classroom permission to Campus Admin.'});
  }catch(error){return res.status(500).json({error:error.message});}
 }
 next();
}
