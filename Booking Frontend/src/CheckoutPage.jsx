
import "./CheckoutPage.css";
import { useEffect,useState } from "react";
import { socket } from "./utlis/socket";
import toast from "react-hot-toast";
import { useNavigate } from "react-router-dom";
import api from "./utlis/api";
export const CheckoutPage = () => {
  const bookingData = JSON.parse(localStorage.getItem("bookingData"));
  const user = JSON.parse(localStorage.getItem("user"));
    const { event, electedSeats } = bookingData;
  const [timeLeft,setTimeLeft]=useState(300)
  const navigate=useNavigate()
  useEffect(()=>{
    const interval=setInterval(()=>{
      setTimeLeft(prev=>{
        if(prev<=1){
          clearInterval(interval)
          socket.emit("unlock-seats",{
            eventId:event._id,
            seatIds:electedSeats,
            userId:user._id,

          })
          toast.error("Time expired")
          navigate("/")
          return 0;
        }
        return prev-1;
      })
    },1000)
    return ()=>clearInterval(interval)
  },[])
  
  if (!bookingData) {
    return (
      <div className="checkout-page">
        <div className="checkout-empty">
          <h2>No Booking Found</h2>
          <p>Please select an event and seats first.</p>
        </div>
      </div>
    );
  }
  



  const totalAmount = event.price * electedSeats.length;

  const proceedCheckout=async()=>{
    try{
    const response=await api.post(`http://localhost:8000/events/event/checkout/${bookingData.event._id}`,{amount:totalAmount,seats:bookingData.electedSeats})
    if(response.status==200){
      console.log("Razorpay order created")
      console.log(response.data)
      const order=response.data.data
      const options = {
                key: import.meta.env.VITE_RAZORPAY_KEY_ID,

                amount: order.amount,
                currency: order.currency,

                name: "Event Booking",
                description: bookingData.event.title,

                order_id: order.id,

                handler: async function (paymentResponse) {
                    console.log("Payment successful!");
                    console.log(paymentResponse);
                    try {
                        const response = await api.post("http://localhost:8000/events/event/verify-payment",
                        {
                          razorpay_order_id: paymentResponse.razorpay_order_id,
                          razorpay_payment_id: paymentResponse.razorpay_payment_id,
                          razorpay_signature: paymentResponse.razorpay_signature,
                          eventId: bookingData.event._id,
                          seats: bookingData.electedSeats
                        }
                        );

                        console.log(response.data);

                        // Navigate to booking confirmation page

                    } catch (error) {
                      console.log("Payment verification failed:", error);
                    }
                },

                prefill: {
                    name: user.fullName,
                    email: user.email
                },

                theme: {
                    color: "#3399cc"
                }
            };
            const razorpay = new window.Razorpay(options);

            razorpay.open();
    }else{
      console.log("Some error occured code:",response.status)
    }
  }
  catch(e){
    console.log(e)
  }
  }

  return (
    <div className="checkout-page">
    <p>Time left:{String(Math.floor(timeLeft/60)).padStart(2,"0")}:{String(Math.floor(timeLeft%60)).padStart(2,"0")}</p>
  <h1 className="checkout-title">Checkout</h1>

  <div className="checkout-container">
    {/* =========================
        LEFT SIDE
    ========================= */}

    <div className="checkout-left">
      <h2 className="checkout-section-title">
        Event Details
      </h2>

      <div className="checkout-event-card">
        <img
          src={event.posterUrl}
          alt={event.title}
          className="checkout-event-image"
        />

        <div className="checkout-event-info">
          <h3>{event.title}</h3>

          <p>
            <strong>Date:</strong>{" "}
            {new Date(event.date).toLocaleDateString("en-IN", {
              day: "2-digit",
              month: "short",
              year: "numeric",
            })}
          </p>

          <p>
            <strong>Time:</strong>{" "}
            {new Date(event.date).toLocaleTimeString("en-IN", {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </p>

          <p>
            <strong>Venue:</strong> {event.venue}
          </p>

          <p>
            <strong>City:</strong> {event.city}
          </p>

          <p>
            <strong>Price per seat:</strong> ₹{event.price}
          </p>
        </div>
      </div>

      {/* =========================
          SELECTED SEATS
      ========================= */}

      <div className="checkout-selected-seats-card">
        <h2 className="checkout-section-title">
          Seats Selected
        </h2>

        <div className="checkout-selected-seats-text">
          {electedSeats.join(", ")}
        </div>
      </div>
    </div>

    {/* =========================
        RIGHT SIDE
    ========================= */}

    <div className="checkout-right">
      {/* =========================
          USER DETAILS
      ========================= */}

      <div className="checkout-block">
        <h2 className="checkout-section-title">
          User Details
        </h2>

        <div className="checkout-card checkout-user-details-card">
          <div className="checkout-user-detail-row">
            <strong>Full Name:</strong>
            <span>{user?.fullName || "N/A"}</span>
          </div>

          <div className="checkout-user-detail-row">
            <strong>Email:</strong>
            <span>{user?.email || "N/A"}</span>
          </div>
        </div>
      </div>

      {/* =========================
          PAYMENT SUMMARY
      ========================= */}

      <div className="checkout-block">
        <h2 className="checkout-section-title">
          Payment Summary
        </h2>

        <div className="checkout-card checkout-payment-card">
          <div className="checkout-payment-row">
            <span>Price per seat</span>
            <strong>₹{event.price}</strong>
          </div>

          <div className="checkout-payment-row">
            <span>Number of seats</span>
            <strong>{electedSeats.length}</strong>
          </div>

          <div className="checkout-payment-row">
            <span>Subtotal</span>
            <strong>₹{totalAmount}</strong>
          </div>

          <div className="checkout-payment-total">
            <span>Total Amount</span>
            <strong>₹{totalAmount}</strong>
          </div>

          <button
            className="checkout-proceed-pay-button"
            onClick={() => {
              console.log("Proceeding to payment...");
              proceedCheckout()
            }}
          >
            Proceed to Pay
          </button>
        </div>
      </div>
    </div>
  </div>
</div>
  );
};

