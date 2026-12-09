import { Router } from 'express';
import { modelFor } from '../models/Record.js';
const router=Router();
router.get('/availability/halls',async(req,res)=>{try{const {date,start,end}=req.query;if(!date||!start||!end||String(end)<=String(start))return res.status(400).json({error:'Provide date, start and end time.'});const halls=await modelFor('campus_halls').find({is_active:{$ne:false}}).lean();const bookings=await modelFor('hall_bookings').find({booking_date:String(date),status:{$in:['approved','pending']},start_time:{$lt:String(end)},end_time:{$gt:String(start)}}).select('hall_id status start_time end_time').lean();res.json({data:halls.map(h=>({id:String(h._id),name:h.name,capacity:h.capacity,location:h.location,available:!bookings.some(b=>b.hall_id===String(h._id)),pendingConflict:bookings.some(b=>b.hall_id===String(h._id)&&b.status==='pending')}))});}catch(e){res.status(400).json({error:e.message});}});
export default router;
