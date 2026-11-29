import {upload} from "../middlewares/multer.middleware.js"
import { Router } from "express";
import { getEventsByCity,addEvent,getEventById,checkout,verifyPayment } from "../controllers/event.controller.js";
import { verifyJWT } from "../middlewares/authentication.middleware.js";

const router=Router()
router.use(verifyJWT)
router.get("/:city",getEventsByCity)
router.post("/",upload.single("posterImage"),addEvent)
router.get("/event/:id",getEventById)
router.post("/event/checkout/:id",checkout)
router.post("/event/verify-payment",verifyPayment)
export default router


