const paymentModel = require('../models/payment.model');
const orderModel = require('../models/order.model');
const subscriptionModel = require('../models/subscription.model');
const userModel = require('../models/user.model');

// Create a new payment
async function createPayment(req, res) {
  try {
    const userId = req.userId;
    const { orderId, vendorId, amount, paymentMethod, transactionId, paymentDetails, subscriptionId } = req.body;

    if (!amount || !paymentMethod) {
      return res.status(400).json({ message: 'amount and paymentMethod are required' });
    }

    // Create payment record
    const payment = await paymentModel.create({
      userId,
      orderId,
      vendorId,
      amount,
      paymentMethod,
      transactionId: transactionId || `TXN_${Date.now()}`,
      paymentDetails: paymentDetails || {},
      status: 'completed' // Assume immediate completion for now
    });

    // Update order status to paid (if an order was provided)
    if (orderId) {
      await orderModel.findByIdAndUpdate(orderId, { 
        status: 'paid',
        paymentInfo: {
          paymentId: payment._id,
          transactionId: payment.transactionId,
          method: paymentMethod
        }
      });
    }

    // If this payment is for a subscription, update the subscription record
    if (subscriptionId) {
      const subscription = await subscriptionModel.findById(subscriptionId);
      if (subscription) {
        const start = new Date();
        const end = new Date(start);
        end.setMonth(end.getMonth() + (subscription.months || 1));

        subscription.status = 'active';
        subscription.startDate = start;
        subscription.endDate = end;
        subscription.paymentInfo = {
          paymentId: payment._id,
          transactionId: payment.transactionId,
          method: paymentMethod,
        };
        await subscription.save();
      }
    }

    res.status(201).json({
      message: 'Payment processed successfully',
      payment: {
        id: payment._id,
        orderId: payment.orderId,
        amount: payment.amount,
        paymentMethod: payment.paymentMethod,
        status: payment.status,
        transactionId: payment.transactionId,
        createdAt: payment.createdAt
      }
    });
  } catch (error) {
    console.error('createPayment error', error);
    res.status(500).json({ message: 'Error processing payment', error: error.message });
  }
}

// Create a subscription (pending until payment)
async function createSubscription(req, res) {
  try {
    const userId = req.userId;
    const { plan, price, months } = req.body;

    if (!plan || !price) {
      return res.status(400).json({ message: 'plan and price are required' });
    }

    const subscription = await subscriptionModel.create({
      userId,
      plan,
      price,
      months: months || 1,
      status: 'pending'
    });

    return res.status(201).json({ message: 'Subscription created', subscription });
  } catch (error) {
    console.error('createSubscription error', error);
    return res.status(500).json({ message: 'Error creating subscription', error: error.message });
  }
}

// Admin: create subscription for a specific user or all users
async function createSubscriptionAdmin(req, res) {
  try {
    // authMiddleware ensures admin/vendor; require admin
    if (!req.adminId) return res.status(403).json({ message: 'Forbidden: admin only' });

    const { plan, price, months, applyToAll, userId } = req.body;
    if (!plan || !price) return res.status(400).json({ message: 'plan and price are required' });

    if (applyToAll) {
      // create subscription for all users
      const users = await userModel.find({}, '_id');
      const created = [];
      for (const u of users) {
        const s = await subscriptionModel.create({ userId: u._id, plan, price, months: months || 1, status: 'pending' });
        created.push(s);
      }
      return res.status(201).json({ message: 'Subscriptions created for all users', count: created.length });
    }

    // create for particular user
    const targetUserId = userId;
    if (!targetUserId) return res.status(400).json({ message: 'userId is required when applyToAll is false' });
    const user = await userModel.findById(targetUserId);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const subscription = await subscriptionModel.create({ userId: targetUserId, plan, price, months: months || 1, status: 'pending' });
    return res.status(201).json({ message: 'Subscription created', subscription });
  } catch (error) {
    console.error('createSubscriptionAdmin error', error);
    return res.status(500).json({ message: 'Error creating admin subscription', error: error.message });
  }
}

// Get all subscriptions (admin only)
async function getAllSubscriptions(req, res) {
  try {
    if (!req.adminId) return res.status(403).json({ message: 'Forbidden: admin only' });
    
    const subs = await subscriptionModel.find()
      .populate('userId', 'username email phone')
      .sort({ createdAt: -1 });
    
    return res.status(200).json({ message: 'All subscriptions retrieved', subscriptions: subs });
  } catch (error) {
    console.error('getAllSubscriptions error', error);
    return res.status(500).json({ message: 'Error fetching subscriptions', error: error.message });
  }
}

// Get user's subscriptions
async function getUserSubscriptions(req, res) {
  try {
    const userId = req.userId;
    const subs = await subscriptionModel.find({ userId }).sort({ createdAt: -1 });
    return res.status(200).json({ message: 'Subscriptions retrieved', subscriptions: subs });
  } catch (error) {
    console.error('getUserSubscriptions error', error);
    return res.status(500).json({ message: 'Error fetching subscriptions', error: error.message });
  }
}

// Get payment history for user
async function getUserPayments(req, res) {
  try {
    const userId = req.userId;
    const payments = await paymentModel.find({ userId })
      .populate('orderId', 'items total status')
      .populate('vendorId', 'CompanyName email')
      .sort({ createdAt: -1 });

    res.status(200).json({
      message: 'Payments retrieved successfully',
      payments
    });
  } catch (error) {
    console.error('getUserPayments error', error);
    res.status(500).json({ message: 'Error fetching payments', error: error.message });
  }
}

// Get payment by ID
async function getPaymentById(req, res) {
  try {
    const { paymentId } = req.params;
    const payment = await paymentModel.findById(paymentId)
      .populate('userId', 'username email')
      .populate('orderId')
      .populate('vendorId', 'CompanyName email');

    if (!payment) {
      return res.status(404).json({ message: 'Payment not found' });
    }

    res.status(200).json({
      message: 'Payment retrieved successfully',
      payment
    });
  } catch (error) {
    console.error('getPaymentById error', error);
    res.status(500).json({ message: 'Error fetching payment', error: error.message });
  }
}

// Update payment status (admin/vendor)
async function updatePaymentStatus(req, res) {
  try {
    const { paymentId } = req.params;
    const { status } = req.body;

    const validStatuses = ['pending', 'completed', 'failed', 'cancelled'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    const payment = await paymentModel.findByIdAndUpdate(
      paymentId,
      { status, updatedAt: Date.now() },
      { new: true }
    );

    if (!payment) {
      return res.status(404).json({ message: 'Payment not found' });
    }

    res.status(200).json({
      message: 'Payment status updated successfully',
      payment
    });
  } catch (error) {
    console.error('updatePaymentStatus error', error);
    res.status(500).json({ message: 'Error updating payment status', error: error.message });
  }
}

// Approve subscription (admin only)
async function approveSubscription(req, res) {
  try {
    if (!req.adminId) return res.status(403).json({ message: 'Forbidden: admin only' });
    
    const { subscriptionId } = req.params;
    const subscription = await subscriptionModel.findByIdAndUpdate(
      subscriptionId,
      { status: 'active', updatedAt: Date.now() },
      { new: true }
    ).populate('userId', 'username email');

    if (!subscription) {
      return res.status(404).json({ message: 'Subscription not found' });
    }

    res.status(200).json({
      message: 'Subscription approved successfully',
      subscription
    });
  } catch (error) {
    console.error('approveSubscription error', error);
    res.status(500).json({ message: 'Error approving subscription', error: error.message });
  }
}

// Update subscription status (admin only)
async function updateSubscriptionStatus(req, res) {
  try {
    if (!req.adminId) return res.status(403).json({ message: 'Forbidden: admin only' });
    
    const { subscriptionId } = req.params;
    let { status } = req.body;

    if (!status) return res.status(400).json({ message: 'status is required' });

    status = String(status).toLowerCase();
    if (status === 'canceled') status = 'cancelled';

    const validStatuses = ['pending', 'active', 'cancelled', 'expired', 'approved', 'rejected'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({ message: 'Invalid status' });
    }

    let subscription = await subscriptionModel.findByIdAndUpdate(
      subscriptionId,
      { status, updatedAt: Date.now() },
      { new: true }
    ).populate('userId', 'username email');

    if (!subscription) {
      return res.status(404).json({ message: 'Subscription not found' });
    }

    // If admin cancelled the subscription, ensure it no longer grants access
    if (status === 'cancelled') {
      await subscriptionModel.findByIdAndUpdate(subscriptionId, {
        startDate: null,
        endDate: Date.now(),
        paymentInfo: {},
        updatedAt: Date.now()
      });
      subscription = await subscriptionModel.findById(subscriptionId).populate('userId', 'username email');
    }

    res.status(200).json({
      message: 'Subscription status updated successfully',
      subscription
    });
  } catch (error) {
    console.error('updateSubscriptionStatus error', error);
    res.status(500).json({ message: 'Error updating subscription status', error: error.message });
  }
}

// Cancel subscription by the owning user
async function cancelSubscriptionByUser(req, res) {
  try {
    const userId = req.userId;
    const { subscriptionId } = req.params;

    const subscription = await subscriptionModel.findById(subscriptionId);
    if (!subscription) return res.status(404).json({ message: 'Subscription not found' });
    if (!subscription.userId || String(subscription.userId) !== String(userId)) {
      return res.status(403).json({ message: 'Forbidden: not your subscription' });
    }

    // Only allow cancelling pending or active subscriptions via user action
    if (!['pending', 'active'].includes(subscription.status)) {
      return res.status(400).json({ message: `Cannot cancel subscription in status '${subscription.status}'` });
    }

    subscription.status = 'cancelled';
    subscription.updatedAt = Date.now();
    await subscription.save();

    return res.status(200).json({ message: 'Subscription cancelled', subscription });
  } catch (error) {
    console.error('cancelSubscriptionByUser error', error);
    return res.status(500).json({ message: 'Error cancelling subscription', error: error.message });
  }
}

// Delete subscription (admin can delete any; user can delete own)
async function deleteSubscription(req, res) {
  try {
    const subscriptionId = req.params.subscriptionId;
    const subscription = await subscriptionModel.findById(subscriptionId);
    if (!subscription) return res.status(404).json({ message: 'Subscription not found' });

    // If admin, allow delete
    if (req.adminId) {
      await subscriptionModel.findByIdAndDelete(subscriptionId);
      return res.status(200).json({ message: 'Subscription deleted by admin' });
    }

    // If user, ensure ownership
    if (req.userId) {
      if (!subscription.userId || String(subscription.userId) !== String(req.userId)) {
        return res.status(403).json({ message: 'Forbidden: not your subscription' });
      }
      await subscriptionModel.findByIdAndDelete(subscriptionId);
      return res.status(200).json({ message: 'Subscription deleted' });
    }

    return res.status(403).json({ message: 'Forbidden' });
  } catch (error) {
    console.error('deleteSubscription error', error);
    return res.status(500).json({ message: 'Error deleting subscription', error: error.message });
  }
}

// Get user's orders with payment info
async function getUserOrders(req, res) {
  try {
    const userId = req.userId;
    
    const orders = await orderModel.find({ userId })
      .populate('vendorId', 'CompanyName email')
      .sort({ createdAt: -1 });

    // Enrich orders with payment info
    const ordersWithPayments = await Promise.all(
      orders.map(async (order) => {
        const payment = await paymentModel.findOne({ orderId: order._id });
        return {
          ...order.toObject(),
          paymentStatus: payment?.status || 'pending',
          paymentMethod: payment?.paymentMethod || 'N/A'
        };
      })
    );

    return res.status(200).json({ 
      message: 'Orders retrieved',
      orders: ordersWithPayments
    });
  } catch (error) {
    console.error('getUserOrders error', error);
    return res.status(500).json({ message: 'Error fetching orders', error: error.message });
  }
}

module.exports = { createPayment, createSubscription, createSubscriptionAdmin, getAllSubscriptions, getUserSubscriptions, approveSubscription, updateSubscriptionStatus, cancelSubscriptionByUser, deleteSubscription, getUserPayments, getPaymentById, updatePaymentStatus, getUserOrders };
