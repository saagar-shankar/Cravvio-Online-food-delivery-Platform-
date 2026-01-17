import React, { useState, useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { FaCreditCard, FaWallet, FaMoneyBillWave } from "react-icons/fa";
import { SiPhonepe, SiGooglepay, SiPaytm } from "react-icons/si";
import confetti from "canvas-confetti";
import { apiClient } from './config/api';

export default function PaymentsPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const stateData = location.state || {};
  const orders =
    stateData.orders ||
    (stateData.orderId
      ? [
          {
            orderId: stateData.orderId,
            vendorId: stateData.vendorId,
            vendorName: stateData.vendorName || "Vendor",
            amount: stateData.amount,
            items: stateData.items,
          },
        ]
      : []);

    const subscription = stateData.subscription || null;

  const totalAmount = stateData.totalAmount || stateData.amount || 499;

  const [selected, setSelected] = useState("");
  const [showSuccess, setShowSuccess] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [upiId, setUpiId] = useState("");
  const [cardNumber, setCardNumber] = useState("");

  // ❗ If no orders or subscription found
  if (orders.length === 0 && !subscription) {
    return (
      <div className="min-h-screen bg-gradient-to-r from-emerald-50 to-emerald-100 flex items-center justify-center">
        <div className="bg-white p-8 rounded-lg shadow-lg text-center">
          <h2 className="text-2xl font-bold text-emerald-700 mb-4">
            No Orders Found
          </h2>
          <p className="text-gray-600 mb-6">
            Please place an order first before making a payment.
          </p>
          <button
            onClick={() => navigate("/usermenu")}
            className="bg-emerald-600 text-white px-6 py-2 rounded-lg hover:bg-emerald-700"
          >
            Back to Menu
          </button>
        </div>
      </div>
    );
  }

  // ⭐ Spotlight animation
  useEffect(() => {
    const spotlight = document.querySelector(".spotlight");
    const move = (e) => {
      spotlight?.style?.setProperty("--x", `${e.clientX}px`);
      spotlight?.style?.setProperty("--y", `${e.clientY}px`);
    };
    window.addEventListener("pointermove", move);
    return () => window.removeEventListener("pointermove", move);
  }, []);

  // ⭐ Success animation with backend payment processing
  const handleOrderConfirm = async () => {
    setLoading(true);
    setMessage("");

    try {
      // Process payment for each order (if any)
      for (const order of orders) {
        const paymentData = {
          orderId: order.orderId,
          vendorId: order.vendorId,
          amount: order.amount || 0,
          paymentMethod: selected,
          transactionId: `TXN_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          paymentDetails: {}
        };

        if (selected === "upi" && upiId) {
          paymentData.paymentDetails.upiId = upiId;
        } else if (selected === "card" && cardNumber) {
          paymentData.paymentDetails.cardLast4 = cardNumber.slice(-4);
          paymentData.paymentDetails.cardNetwork = "Visa";
        }

        // Call backend to save payment
        await apiClient.post('/api/payment/create', paymentData);
      }

      // If subscription present, process it as well
      if (subscription) {
        const subPayment = {
          subscriptionId: subscription._id,
          amount: subscription.price || totalAmount,
          paymentMethod: selected,
          transactionId: `TXN_SUB_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
          paymentDetails: subscription.plan ? { plan: subscription.plan } : {}
        };

        if (selected === "upi" && upiId) subPayment.paymentDetails.upiId = upiId;
        if (selected === "card" && cardNumber) subPayment.paymentDetails.cardLast4 = cardNumber.slice(-4);

        await apiClient.post('/api/payment/create', subPayment);
      }

      setShowSuccess(true);
      setMessage(`Payment successful for all ${orders.length} order(s)!`);

      confetti({
        particleCount: 200,
        spread: 90,
        startVelocity: 40,
      });

      setTimeout(() => {
        setShowSuccess(false);
        navigate("/usermenu");
      }, 2500);
    } catch (error) {
      console.error("Payment error:", error);
      setMessage(error.response?.data?.message || "Payment failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const options = [
    {
      id: "upi",
      label: "UPI",
      icons: [
        <SiGooglepay size={30} />,
        <SiPhonepe size={30} />,
        <SiPaytm size={30} />,
      ],
    },
    { id: "card", label: "Credit / Debit Card", icons: [<FaCreditCard size={28} />] },
    { id: "wallet", label: "Wallets", icons: [<FaWallet size={28} />] },
    { id: "cod", label: "Cash on Delivery", icons: [<FaMoneyBillWave size={28} />] },
  ];

  return (
    <div className="relative min-h-screen flex justify-center items-center p-4">
      <div className="ambient-glow"></div>
      <div className="spotlight"></div>

      <div className="w-full max-w-lg bg-white shadow-xl rounded-2xl p-6 relative z-10 ">
        <h1 className="text-2xl font-bold text-gray-800 mb-2 ">Payment Options</h1>
        <p className="text-gray-500 text-sm mb-6">
          Complete your payment securely to proceed.
        </p>

        <div className="bg-green-50 border border-green-200 p-4 rounded-xl flex justify-between items-center mb-6">
          <span className="text-lg">Total Amount</span>
          <span className="text-2xl text-green-700 font-bold">₹{totalAmount}</span>
        </div>

        {/* Subscription Summary (if any) */}
        {subscription && (
          <div className="bg-blue-50 border border-blue-100 p-4 rounded-xl mb-6">
            <div className="flex justify-between items-center mb-2">
              <div>
                <div className="text-sm text-blue-700 font-semibold">Subscription</div>
                <div className="text-lg font-bold">{subscription.plan} Plan</div>
              </div>
              <div className="text-right">
                <div className="text-sm">Duration: {subscription.months || 1} month(s)</div>
                <div className="text-xl font-bold">₹{subscription.price}</div>
              </div>
            </div>
            {subscription.status === 'active' && subscription.startDate && (
              <div className="text-xs text-gray-600">Active from {new Date(subscription.startDate).toLocaleDateString()} to {new Date(subscription.endDate).toLocaleDateString()}</div>
            )}
          </div>
        )}

        <div className="space-y-3 mb-6">
          {options.map((opt) => (
            <motion.div
              key={opt.id}
              whileTap={{ scale: 0.97 }}
              onClick={() => setSelected(opt.id)}
              className={`flex justify-between items-center p-4 border rounded-xl cursor-pointer transition-all ${
                selected === opt.id ? "border-green-600 bg-green-50" : "border-gray-300"
              }`}
            >
              <div className="flex items-center gap-3">
                {opt.icons[0]}
                <span className="text-gray-800 font-medium">{opt.label}</span>
              </div>
            </motion.div>
          ))}
        </div>

        {/* Message Display */}
        {message && (
          <div className={`p-4 rounded-lg mb-6 ${
            message.includes("successful")
              ? "bg-green-50 text-green-700 border border-green-200"
              : "bg-red-50 text-red-700 border border-red-200"
          }`}>
            {message}
          </div>
        )}

        <AnimatePresence mode="wait">
          {selected === "upi" && <UPISection amount={totalAmount} onUpiIdChange={setUpiId} upiId={upiId} />}
          {selected === "card" && <CardSection onCardNumberChange={setCardNumber} cardNumber={cardNumber} />}
          {selected === "wallet" && <WalletSection />}
          {selected === "cod" && <CODSection onConfirm={handleOrderConfirm} loading={loading} />}
        </AnimatePresence>

        {/* Cancel Button */}
        {selected && (
          <button
            onClick={() => navigate("/usermenu")}
            className="w-full mt-4 bg-gray-400 text-white p-3 rounded-lg hover:bg-gray-500 font-semibold"
          >
            Cancel
          </button>
        )}
      </div>

      <AnimatePresence>
        {showSuccess && <SuccessPopup onClose={() => setShowSuccess(false)} />}
      </AnimatePresence>
    </div>
  );
}

/* ================= UPI Section ================= */
function UPISection({ amount, onUpiIdChange, upiId }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      className="bg-gray-50 p-5 rounded-xl border"
    >
      <h2 className="text-lg font-semibold mb-3">Pay Using UPI</h2>
      <input
        type="text"
        placeholder="Enter UPI ID (e.g., yourname@upi)"
        value={upiId}
        onChange={(e) => onUpiIdChange(e.target.value)}
        className="w-full border p-3 rounded-lg mb-3"
      />
      <button className="w-full bg-green-600 text-white p-3 rounded-xl hover:bg-green-700">
        Pay ₹{amount}
      </button>
    </motion.div>
  );
}

/* ================= Card Section ================= */
function CardSection({ onCardNumberChange, cardNumber }) {
  return (
    <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1 }} className="bg-gray-50 p-5 rounded-xl border">
      <h2 className="text-lg font-semibold mb-3">Card Payment</h2>
      <input 
        type="text" 
        placeholder="Card Number" 
        value={cardNumber}
        onChange={(e) => onCardNumberChange(e.target.value.replace(/\D/g, "").slice(0, 16))}
        className="w-full border p-3 rounded-lg mb-3" 
      />
      <div className="flex gap-3 mb-3">
        <input type="text" placeholder="MM/YY" className="w-1/2 border p-3 rounded-lg" />
        <input type="text" placeholder="CVV" className="w-1/2 border p-3 rounded-lg" />
      </div>
      <button className="w-full bg-green-600 text-white p-3 rounded-xl hover:bg-green-700">Pay Securely</button>
    </motion.div>
  );
}

/* ================= Wallet Section ================= */
function WalletSection() {
  return (
    <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1 }} className="bg-gray-50 p-5 rounded-xl border">
      <h2 className="text-lg font-semibold mb-4">Wallet Options</h2>
      <div className="flex gap-4 mb-4">
        <SiPaytm size={40} />
        <SiPhonepe size={40} />
      </div>
      <button className="w-full bg-green-600 text-white p-3 rounded-xl">
        Continue to Wallet
      </button>
    </motion.div>
  );
}

/* ================= COD Section ================= */
function CODSection({ onConfirm, loading }) {
  return (
    <motion.div initial={{ opacity: 0, y: 15 }} animate={{ opacity: 1 }} className="bg-gray-50 p-5 rounded-xl border">
      <h2 className="text-lg font-semibold mb-2">Cash on Delivery</h2>
      <p className="text-gray-600 mb-4">Pay when your order arrives.</p>
      <button 
        onClick={onConfirm} 
        disabled={loading}
        className="w-full bg-green-600 text-white p-3 rounded-xl hover:bg-green-700 disabled:opacity-50"
      >
        {loading ? "Processing..." : "Confirm Order"}
      </button>
    </motion.div>
  );
}

/* ================= Success Popup ================= */
function SuccessPopup({ onClose }) {
  return (
    <motion.div className="fixed inset-0 bg-black/40 flex justify-center items-center z-50">
      <motion.div
        initial={{ scale: 0.5, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        className="bg-white p-8 rounded-2xl shadow-lg text-center max-w-sm"
      >
        <h1 className="text-3xl font-bold text-green-600 mb-2">🎉 Order Placed!</h1>
        <p className="text-gray-700 mb-6">Your delicious meal is on the way!</p>
        <button onClick={onClose} className="bg-green-600 text-white px-4 py-2 rounded-lg hover:bg-green-700">
          OK
        </button>
      </motion.div>
    </motion.div>
  );
}
