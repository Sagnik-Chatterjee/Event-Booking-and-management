import mongoose from "mongoose";
import { Event} from "../models/event.model.js";
import { ApiError } from "../utils/ApiError.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { uploadCloudinary } from "../utils/cloudinary.js";
import { User } from "../models/user.model.js";
import { Ticket } from "../models/ticket.model.js";
import Razorpay from "razorpay";
import crypto from "crypto"
import redis from "../config/redis.js";

const generateSeatLayout = (rows, columns, seats = []) => {
    const seatLayout = [];

    for (let i = 0; i < rows; i++) {
        const row = [];
        const rowName = String.fromCharCode(65 + i);

        for (let j = 1; j <= columns; j++) {
            const seatNumber = `${rowName}${j}`;

            row.push({
                seatNumber,
                status: seats.includes(seatNumber) ? "Booked" : "Available"
            });
        }

        seatLayout.push(row);
    }

    return seatLayout;
};
const getEventsByCity=asyncHandler(async(req,res)=>{
    const {city}=req.params
    const events = await Event.find({
  city: { $regex: city, $options: "i" },
  status: "Confirmed",
  date: { $gt: new Date() }
}).populate({
  path: "owner",
  select: "-password -refreshToken"
});
    return res.status(200).json(new ApiResponse(200,events))
})

const addEvent=asyncHandler(async(req,res)=>{
    console.log(req.body)
    const{title,description,duration,price,date,venue,city,noOfSeatRows,noOfSeatColumns}=req.body
    const seatLayout=generateSeatLayout(noOfSeatRows,noOfSeatColumns)
    if([title,description,duration,price,date,venue,city,noOfSeatRows,noOfSeatColumns].some((e)=> e?.trim() ==="")){
    throw new ApiError(400, "All fields are required")
}
const posterLocalPath=req.file?.path
    if(!posterLocalPath){
        throw new ApiError(400,"Poster file is missing")
    }
    const posterUrl=await uploadCloudinary(posterLocalPath)

    if(!posterUrl){
        throw new ApiError(400,"Error while uploading on poster")
    }
    const event=await Event.create({
        title,description,duration,price,date,venue,city,noOfSeatRows,noOfSeatColumns,seatLayout,posterUrl:posterUrl.url,owner:req.user._id
    })
    if(!event){
        throw new ApiError(500,"Something went wrong")
    }
    return res.status(200).json(new ApiResponse(200,event))
})
const getEventById=asyncHandler(async(req,res)=>{
    const {id}=req.params
    const event=await Event.find({_id:new mongoose.Types.ObjectId(id),status:"Confirmed"}).populate({path: "owner",select: "-password -refreshToken"});
    if(!event){
        throw new ApiError(400,"Event does not exist")
    }
    if(event.date<new Date()){
        throw new ApiError(401,"Event has expired")
    }
    return res.status(200).json(new ApiResponse(200,event))
})

const checkout=asyncHandler(async(req,res)=>{
    const {RAZORPAY_ID_KEY,RAZORPAY_SECRET_KEY}=process.env
    const razorpayInstance=new Razorpay({key_id:RAZORPAY_ID_KEY, key_secret:RAZORPAY_SECRET_KEY})
    const{amount,seats}=req.body
    const{id}=req.params
    const user_id=req.user._id
    const user= await User.findById(user_id)
    const options={amount:amount*100, currency:'INR', receipt:user.email}
    const order=await razorpayInstance.orders.create(options)
    console.log(order)
    return res.status(200).json(new ApiResponse(200,order,"Order"))
})

const verifyPayment=asyncHandler(async(req,res)=>{
const {
        razorpay_order_id,
        razorpay_payment_id,
        razorpay_signature,
        eventId,
        seats
    } = req.body;
    const userId = req.user._id;

    const body = razorpay_order_id + "|" + razorpay_payment_id;

    const expectedSignature = crypto
        .createHmac("sha256", process.env.RAZORPAY_SECRET_KEY)
        .update(body)
        .digest("hex");

    const isAuthentic = crypto.timingSafeEqual(
        Buffer.from(expectedSignature),
        Buffer.from(razorpay_signature)
    );

    if (!isAuthentic) {
        throw new ApiError(400, "Invalid payment signature");
    }

    const razorpayInstance = new Razorpay({
        key_id: process.env.RAZORPAY_ID_KEY,
        key_secret: process.env.RAZORPAY_SECRET_KEY
    });

    const payment = await razorpayInstance.payments.fetch(
        razorpay_payment_id
    );

    if (
        payment.order_id !== razorpay_order_id ||
        payment.status !== "captured"
    ) {
        throw new ApiError(400, "Payment not completed");
    }

    const event = await Event.findById(eventId);

    if (!event) {
        throw new ApiError(404, "Event not found");
    }

    for (const seatId of seats) {
        const seat = event.seatLayout
            .flat()
            .find(s => s.seatNumber === seatId);

        if (!seat || seat.status !== "Available") {
            throw new ApiError(409, `Seat ${seatId} is not available`);
        }

        // Check whether this user owns the Redis lock
        const lockOwner = await redis.get(
            `seat-lock:${eventId}:${seatId}`
        );

        if (lockOwner !== userId.toString()) {
            throw new ApiError(409, `Seat lock expired for ${seatId}`);
        }
    }

        event.seatLayout = event.seatLayout.map(row =>
        row.map(seat => {
            if (seats.includes(seat.seatNumber)) {
                return {
                    ...seat.toObject?.() ?? seat,
                    status: "Booked"
                };
            }
            return seat;
        })
    );

    await event.save();

     const ticket = await Ticket.create({
        owner: userId,
        event: eventId,
        noOfSeats: seats.length,
        seats: seats
    });
    return res.status(200).json(
        new ApiResponse(
            200,
            ticket,
            "Payment verified and ticket booked successfully"
        )
    );
})


export {getEventsByCity,addEvent,getEventById,checkout,verifyPayment}