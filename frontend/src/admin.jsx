import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { apiClient } from './config/api';
import AdminStats from './AdminStats';
import AdminOrders from './AdminOrders';
import AdminUsers from './AdminUsers';
import AdminVendors from './AdminVendors';
import SupportRequests from './SupportRequests';
import AdminPayments from './AdminPayments';

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [admin, setAdmin] = useState(null);
  const [orders, setOrders] = useState([]);
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  
  // Subscription Management States
  const [subscriptions, setSubscriptions] = useState([]);
  const [users, setUsers] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [selectedTab, setSelectedTab] = useState("dashboard"); // dashboard, subscriptions, vendors
  
  // Form States
  const [subFormData, setSubFormData] = useState({
    plan: "Basic",
    price: 1299,
    months: 1,
    applyToAll: true,
    userId: ""
  });
  const [vendorFormData, setVendorFormData] = useState({
    vendorId: "",
    status: "approved"
  });
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [confirmModalData, setConfirmModalData] = useState({ subId: null, status: null, title: '', message: '' });

  // Fetch helpers
  const fetchSubscriptions = async () => {
    try {
      const res = await apiClient.get('/api/payment/subscription/all');
      setSubscriptions(res.data.subscriptions || res.data || []);
    } catch (err) {
      console.warn('fetchSubscriptions error', err?.response?.data || err.message);
    }
  };

  const fetchVendors = async () => {
    try {
      const res = await apiClient.get('/api/user/admin/vendors');
      const list = res.data.vendors || res.data || [];
      const normalizeStatus = (s) => {
        if (!s) return 'pending';
        const ss = String(s).toLowerCase();
        if (ss === 'active') return 'approved';
        if (ss === 'inactive') return 'pending';
        if (ss.includes('panding')) return 'pending';
        if (['approved','pending','rejected','suspended'].includes(ss)) return ss;
        return ss;
      };
      setVendors(list.map(v => ({ ...v, status: normalizeStatus(v.status) })));
    } catch (err) {
      console.warn('fetchVendors error', err?.response?.data || err.message);
    }
  };

  const fetchUsers = async () => {
    try {
      const res = await apiClient.get('/api/user/admin/users');
      setUsers(res.data.users || res.data || []);
    } catch (err) {
      console.warn('fetchUsers error', err?.response?.data || err.message);
    }
  };

  const fetchStats = async () => {
    try {
      const res = await apiClient.get('/api/admin/stats');
      setStats(res.data || {});
    } catch (err) {
      console.warn('fetchStats error', err?.response?.data || err.message);
    }
  };

  const fetchAdminProfile = async () => {
    try {
      const res = await apiClient.get('/api/auth/admin/profile');
      setAdmin(res.data.admin || res.data || null);
    } catch (err) {
      console.warn('fetchAdminProfile error', err?.response?.data || err.message);
      // if unauthorized, navigate to login
      if (err.response?.status === 401) navigate('/login');
    }
  };

  useEffect(() => {
    let mounted = true;
    const loadAll = async () => {
      try {
        await Promise.all([fetchAdminProfile(), fetchStats(), fetchSubscriptions(), fetchVendors(), fetchUsers()]);
      } catch (e) {
        console.error('Admin loadAll error', e);
        if (mounted) setError('Failed to load admin data');
      } finally {
        if (mounted) setLoading(false);
      }
    };
    loadAll();
    return () => { mounted = false; };
  }, [navigate]);
  

  const handleUpdateVendorStatus = async () => {
    setMessage("");
    if (!vendorFormData.vendorId) {
      setMessage("Please select a vendor");
      setMessageType("error");
      return;
    }

    try {
      setIsProcessing(true);
      const res = await apiClient.put(
        `/api/user/admin/vendors/${vendorFormData.vendorId}/status`,
        { status: vendorFormData.status }
      );
      setMessage(res.data.message || `✅ Vendor status updated to ${vendorFormData.status}`);
      setMessageType("success");
      
      // Reset form
      setVendorFormData({ vendorId: "", status: "approved" });
      
      // Refresh vendors
      await Promise.all([fetchVendors(), fetchStats()]);
    } catch (err) {
      console.error('Update vendor error', err);
      setMessage(err.response?.data?.message || '❌ Error updating vendor status');
      setMessageType("error");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleCreateSubscription = async () => {
    setMessage("");
    if (!subFormData.plan || !subFormData.price) {
      setMessage("Please fill in all subscription details");
      setMessageType("error");
      return;
    }
    if (!subFormData.applyToAll && !subFormData.userId) {
      setMessage("Please select a user or enable 'Apply to all users'");
      setMessageType("error");
      return;
    }

    try {
      setIsProcessing(true);
      const payload = {
        plan: subFormData.plan,
        price: Number(subFormData.price),
        months: Number(subFormData.months || 1),
        applyToAll: !!subFormData.applyToAll
      };
      if (!subFormData.applyToAll) payload.userId = subFormData.userId;

      const res = await apiClient.post('/api/payment/subscription/admin/create', payload);
      setMessage(res.data.message || '✅ Subscription created');
      setMessageType('success');

      // Refresh data to reflect new subscription
      await Promise.allSettled([fetchSubscriptions(), fetchStats(), fetchUsers()]);

      // Reset form
      setSubFormData({ plan: 'Basic', price: 1299, months: 1, applyToAll: true, userId: '' });
    } catch (err) {
      console.error('Create subscription error', err);
      setMessage(err.response?.data?.message || '❌ Error creating subscription');
      setMessageType('error');
    } finally {
      setIsProcessing(false);
    }
  };

  const handleApproveSubscription = async (subId) => {
    try {
      setMessage("");
      // Use the approve endpoint for quick approve
      const res = await apiClient.put(`/api/payment/subscription/${subId}/approve`);
      setMessage(res.data.message || "✅ Subscription approved");
      setMessageType("success");
      await Promise.all([fetchSubscriptions(), fetchStats()]);
    } catch (err) {
      console.error('Approve error', err);
      setMessage(err.response?.data?.message || "❌ Error approving subscription");
      setMessageType("error");
    }
  };

  const handleChangeSubscriptionStatus = async (subId, status) => {
    try {
      setMessage("");
      await apiClient.put(`/api/payment/subscription/${subId}/status`, { status });
      setMessage(`✅ Subscription ${status}.`);
      setMessageType('success');
      await Promise.all([fetchSubscriptions(), fetchStats()]);
    } catch (err) {
      console.error('Change subscription status error', err);
      setMessage(err.response?.data?.message || `❌ Error setting status to ${status}`);
      setMessageType('error');
      // If setting to rejected failed, try deleting the subscription as a fallback
      if (status === 'rejected') {
        try {
          await apiClient.delete(`/api/payment/subscription/${subId}`);
          setMessage('✅ Subscription deleted as fallback after reject failed');
          setMessageType('success');
          await Promise.all([fetchSubscriptions(), fetchStats()]);
        } catch (delErr) {
          console.error('Fallback delete failed', delErr);
        }
      }
    }
  };

  const handleDeleteSubscription = async (subId) => {
    if (!confirm('Permanently delete this subscription? This cannot be undone.')) return;
    try {
      setMessage('');
      await apiClient.delete(`/api/payment/subscription/${subId}`);
      setMessage('✅ Subscription deleted');
      setMessageType('success');
      await Promise.all([fetchSubscriptions(), fetchStats()]);
    } catch (err) {
      console.error('Delete subscription error', err);
      setMessage(err.response?.data?.message || '❌ Error deleting subscription');
      setMessageType('error');
    }
  };

  const openConfirmModal = (subId, status, title, messageText) => {
    setConfirmModalData({ subId, status, title, message: messageText });
    setConfirmModalOpen(true);
  };

  const closeConfirmModal = () => {
    setConfirmModalOpen(false);
    setConfirmModalData({ subId: null, status: null, title: '', message: '' });
  };

  const confirmModalConfirm = async () => {
    const { subId, status } = confirmModalData;
    if (!subId || !status) return closeConfirmModal();
    await handleChangeSubscriptionStatus(subId, status);
    closeConfirmModal();
  };

  const handleLogout = () => {
    localStorage.removeItem("auth");
    navigate("/login");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-r from-[#f3f8ea] to-[#e9f5d0] flex items-center justify-center">
        <p className="text-lg font-semibold text-[#6AA200]">Loading...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-r from-[#f3f8ea] to-[#e9f5d0] text-gray-800 font-poppins">
      {/* Navbar */}
      <nav className="flex flex-col sm:flex-row justify-between items-start sm:items-center bg-white shadow-md px-4 sm:px-10 py-4 gap-3 sm:gap-0">
        <h1 className="text-xl sm:text-2xl font-semibold text-[#6AA200]">Cravvio Admin</h1>
        <div className="flex flex-wrap gap-2 sm:gap-4 w-full sm:w-auto">
          <button 
            className={`text-xs sm:text-sm font-medium px-3 py-1 rounded transition ${selectedTab === "dashboard" ? "bg-[#6AA200] text-white" : "text-[#6AA200] hover:bg-emerald-50"}`}
            onClick={() => setSelectedTab("dashboard")}
          >
            Dashboard
          </button>
          <button 
            className={`text-xs sm:text-sm font-medium px-3 py-1 rounded transition ${selectedTab === "orders" ? "bg-[#6AA200] text-white" : "text-[#6AA200] hover:bg-emerald-50"}`}
            onClick={() => navigate("/admin-orders")}
          >
            🧾 Orders
          </button>
          <button 
            className={`text-xs sm:text-sm font-medium px-3 py-1 rounded transition ${selectedTab === "subscriptions" ? "bg-[#6AA200] text-white" : "text-[#6AA200] hover:bg-emerald-50"}`}
            onClick={() => setSelectedTab("subscriptions")}
          >
            📋 Subscriptions
          </button>
          <button 
            className={`text-xs sm:text-sm font-medium px-3 py-1 rounded transition ${selectedTab === "payments" ? "bg-[#6AA200] text-white" : "text-[#6AA200] hover:bg-emerald-50"}`}
           onClick={() => navigate("/admin-payments")}
          >
            💳 Payments
          </button>
          <button 
            className={`text-xs sm:text-sm font-medium px-3 py-1 rounded transition ${selectedTab === "support" ? "bg-[#6AA200] text-white" : "text-[#6AA200] hover:bg-emerald-50"}`}
            onClick={() => navigate("/support-requests")}
          >
            🆘 Support
          </button>
          <button 
            className={`text-xs sm:text-sm font-medium px-3 py-1 rounded transition ${selectedTab === "users" ? "bg-[#6AA200] text-white" : "text-[#6AA200] hover:bg-emerald-50"}`}
             onClick={() => navigate("/admin-users")}
          >
            👥 Users
          </button>
          <button 
            className={`text-xs sm:text-sm font-medium px-3 py-1 rounded transition ${selectedTab === "vendors" ? "bg-[#6AA200] text-white" : "text-[#6AA200] hover:bg-emerald-50"}`}
            onClick={() => setSelectedTab("vendors")}
          >
            🏪 Vendors
          </button>
          <button className="text-[#6AA200] hover:text-[#507a00] text-xs sm:text-sm font-medium" onClick={() => navigate("/SettingsPage")}>
            Settings
          </button>
          <button
            className="text-red-600 font-semibold hover:text-red-700 text-xs sm:text-sm"
            onClick={handleLogout}
          >
            Logout
          </button>
        </div>
      </nav>

      {/* Container */}
      <div className="max-w-6xl mx-auto p-3 sm:p-5">
        
        {selectedTab === "dashboard" && (
          <>
            {/* Welcome Section */}
            <div className="mb-4 sm:mb-6">
              <h2 className="text-2xl sm:text-3xl font-semibold">
                Welcome back, <span className="text-[#6AA200]">{admin?.owner || `Admin`}!</span>
              </h2>
              <p className="text-xs sm:text-sm text-gray-600 mt-1">
                Email: {admin?.email || "admin@cravvio.com"}
              </p>
              <p className="text-xs sm:text-sm text-gray-600">
                Phone: {admin?.phone || "N/A"}
              </p>
              <p className="text-xs sm:text-sm text-gray-600">
                Monitor platform performance, manage subscriptions, vendors, and analyze reports.
              </p>
            </div>

            {/* Stats Section */}
            <AdminStats />

            {/* Manage & Analytics */}
            <div className="grid gap-3 sm:gap-5 md:grid-cols-2">
              {/* Manage Users/Vendors */}
              <div className="bg-white rounded-2xl shadow-md p-3 sm:p-5">
                <h3 className="text-[#6AA200] text-sm sm:text-base md:text-lg font-semibold mb-3">
                  Manage Users & Vendors
                </h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm">
                    <thead>
                      <tr className="text-[#6AA200] border-b">
                        <th className="text-left p-1 sm:p-2">Category</th>
                        <th className="text-left p-1 sm:p-2">Active</th>
                        <th className="text-left p-1 sm:p-2">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b">
                        <td className="p-1 sm:p-2">Users</td>
                        <td className="p-1 sm:p-2">{stats?.totalUsers || "1,245"}</td>
                        <td className="p-1 sm:p-2">
                          <button className="bg-[#6AA200] text-white px-2 sm:px-3 py-1 rounded text-xs hover:bg-[#507a00]" onClick={() => navigate("/ViewPage")}>
                            View
                          </button>
                        </td>
                      </tr>
                      <tr className="border-b">
                        <td className="p-1 sm:p-2">Vendors</td>
                        <td className="p-1 sm:p-2">{stats?.activeVendors || "86"}</td>
                        <td className="p-1 sm:p-2">
                          <button className="bg-[#6AA200] text-white px-2 sm:px-3 py-1 rounded text-xs hover:bg-[#507a00]" onClick={() => setSelectedTab("vendors")}>
                            Manage
                          </button>
                        </td>
                      </tr>
                      <tr>
                        <td className="p-1 sm:p-2">Pending Approvals</td>
                        <td className="p-1 sm:p-2">{stats?.pendingApprovals || "5"}</td>
                        <td className="p-1 sm:p-2">
                          <button className="bg-[#6AA200] text-white px-2 sm:px-3 py-1 rounded text-xs hover:bg-[#507a00]" onClick={() => navigate("/ReviewPage")}>
                            Review
                          </button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
              {/* Confirmation Modal is rendered globally below so it works across tabs */}

              {/* System Analytics */}
              <div className="bg-white rounded-2xl shadow-md p-3 sm:p-5">
                <h3 className="text-[#6AA200] text-sm sm:text-base md:text-lg font-semibold mb-3">
                  System Analytics
                </h3>
                <p className="text-xs sm:text-sm mb-2"><b>Uptime:</b> {stats?.uptime || "99.9"}%</p>
                <p className="text-xs sm:text-sm mb-2"><b>Peak Load:</b> {stats?.peakLoad || "3,200 users/day"}</p>
                <p className="text-xs sm:text-sm mb-3"><b>Most Ordered:</b> {stats?.mostOrderedItem || "Grilled Chicken Bowl"}</p>
                <button className="bg-[#6AA200] text-white w-full sm:w-auto px-3 sm:px-4 py-2 rounded text-xs sm:text-sm hover:bg-[#507a00]" onClick={() => navigate("/FullReportPage")}>
                  View Full Report
                </button>
              </div>
            </div>

            {/* All Orders Section rendered via component */}
            <div className="mt-6"> <AdminOrders/> </div>

            {/* Payments & Support tabs rendered separately */}
            {selectedTab === 'payments' && (
              <div className="mt-6"><AdminPayments /></div>
            )}

            {selectedTab === 'support' && (
              <div className="mt-6"><SupportRequests /></div>
            )}

            {/* Activities & Support */}
            <div className="grid gap-3 sm:gap-5 md:grid-cols-2 mt-4 sm:mt-6">
              {/* Recent Activities */}
              <div className="bg-white rounded-2xl shadow-md p-3 sm:p-5">
                <h3 className="text-[#6AA200] text-sm sm:text-base md:text-lg font-semibold mb-3">Recent Activities</h3>
                {[
                  "🧾 Vendor FoodHub added 5 new dishes.",
                  "👤 New user registration approved.",
                  "⚙ Payment API update completed successfully.",
                  "📦 Order #4581 refunded to customer.",
                ].map((activity, i) => (
                  <div
                    key={i}
                    className="bg-[#f0f6e4] border-l-4 border-[#6AA200] p-2 mb-2 rounded text-xs sm:text-sm"
                  >
                    {activity}
                  </div>
                ))}
              </div>

              {/* Support Requests */}
              <div className="bg-white rounded-2xl shadow-md p-3 sm:p-5">
                <h3 className="text-[#6AA200] text-sm sm:text-base md:text-lg font-semibold mb-3">Support Requests</h3>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs sm:text-sm">
                    <thead>
                      <tr className="text-[#6AA200] border-b">
                        <th className="text-left p-1 sm:p-2">ID</th>
                        <th className="text-left p-1 sm:p-2">Issue</th>
                        <th className="text-left p-1 sm:p-2">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b">
                        <td className="p-1 sm:p-2">#101</td>
                        <td className="p-1 sm:p-2">Payment not received</td>
                        <td className="p-1 sm:p-2 text-orange-500">Pending</td>
                      </tr>
                      <tr className="border-b">
                        <td className="p-1 sm:p-2">#102</td>
                        <td className="p-1 sm:p-2">Vendor registration query</td>
                        <td className="p-1 sm:p-2 text-green-600">Resolved</td>
                      </tr>
                      <tr>
                        <td className="p-1 sm:p-2">#103</td>
                        <td className="p-1 sm:p-2">User login error</td>
                        <td className="p-1 sm:p-2 text-orange-500">In Progress</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <button className="bg-[#6AA200] text-white mt-3 w-full sm:w-auto px-3 sm:px-4 py-2 rounded text-xs sm:text-sm hover:bg-[#507a00]">
                  View All Tickets
                </button>
              </div>
            </div>

            {/* Announcements */}
            <div className="bg-white rounded-2xl shadow-md p-3 sm:p-5 mt-4 sm:mt-6">
              <h3 className="text-[#6AA200] text-sm sm:text-base md:text-lg font-semibold mb-3">Platform Announcements</h3>
              {[
                "🚀 Scheduled maintenance on 20th Oct from 12:00 AM to 2:00 AM.",
                "🎉 New vendor onboarding portal launched!",
                "📢 Reminder: Update privacy policy by end of this month.",
              ].map((msg, i) => (
                <div
                  key={i}
                  className="bg-[#f0f6e4] border-l-4 border-[#6AA200] p-2 mb-2 rounded text-xs sm:text-sm"
                >
                  {msg}
                </div>
              ))}
            </div>
          </>
        )}

        {selectedTab === "subscriptions" && (
          <>
            {/* Create Subscription Section */}
           <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
  <h2 className="text-2xl font-bold text-gray-800 mb-4 flex items-center gap-2">
    📋 Create Subscriptions
  </h2>

  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
    {/* PLAN */}
    <div>
      <label className="block text-sm font-semibold text-gray-700 mb-2">
        Plan
      </label>
      <select
        value={subFormData.plan}
        onChange={(e) =>
          setSubFormData({ ...subFormData, plan: e.target.value })
        }
        className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-[#6AA200]"
      >
        <option>Basic</option>
        <option>Standard</option>
        <option>Premium</option>
        <option>Gold</option>
      </select>
    </div>

    {/* PRICE */}
    <div>
      <label className="block text-sm font-semibold text-gray-700 mb-2">
        Price (₹)
      </label>
      <input
        type="number"
        min="0"
        value={subFormData.price}
        onChange={(e) =>
          setSubFormData({ ...subFormData, price: e.target.value })
        }
        className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-[#6AA200]"
      />
    </div>

    {/* MONTHS */}
    <div>
      <label className="block text-sm font-semibold text-gray-700 mb-2">
        Duration (months)
      </label>
      <input
        type="number"
        min="1"
        value={subFormData.months}
        onChange={(e) =>
          setSubFormData({ ...subFormData, months: e.target.value })
        }
        className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-[#6AA200]"
      />
    </div>
  </div>

  {/* APPLY TO ALL */}
  <div className="mb-4">
    <label className="flex items-center gap-3 p-3 border rounded-lg cursor-pointer hover:bg-emerald-50">
      <input
        type="checkbox"
        checked={subFormData.applyToAll}
        onChange={(e) =>
          setSubFormData({
            ...subFormData,
            applyToAll: e.target.checked,
            userId: ""
          })
        }
        className="w-5 h-5 text-[#6AA200]"
      />
      <span className="font-semibold text-gray-700">
        Apply subscription to all users
      </span>
    </label>
  </div>

  {/* USER SELECT */}
  {!subFormData.applyToAll && (
    <div className="mb-4">
      <label className="block text-sm font-semibold text-gray-700 mb-2">
        Select User
      </label>
      <select
        value={subFormData.userId}
        onChange={(e) =>
          setSubFormData({ ...subFormData, userId: e.target.value })
        }
        className="w-full p-3 border rounded-lg focus:ring-2 focus:ring-[#6AA200]"
      >
        <option value="">-- Select a user --</option>
        {users.map((u) => (
          <option key={u._id} value={u._id}>
            {u.username} ({u.email})
          </option>
        ))}
      </select>
    </div>
  )}

  {/* SUBMIT */}
  <button
    onClick={handleCreateSubscription}
    disabled={isProcessing}
    className="bg-[#6AA200] hover:bg-[#507a00] disabled:opacity-50 text-white px-6 py-3 rounded-lg font-semibold transition"
  >
    {isProcessing ? "⏳ Creating..." : "✅ Create Subscription"}
  </button>
</div>


            {/* Message */}
            {message && (
              <div className={`p-4 rounded-lg mb-6 ${
                messageType === 'success' 
                  ? 'bg-green-50 border-l-4 border-green-500 text-green-800' 
                  : 'bg-red-50 border-l-4 border-red-500 text-red-800'
              }`}>
                {message}
              </div>
            )}

            {/* Subscriptions List */}
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h3 className="text-xl font-bold text-gray-800 mb-4">All Subscriptions</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-[#6AA200] border-b">
                      <th className="text-left p-3">User</th>
                      <th className="text-left p-3">Plan</th>
                      <th className="text-left p-3">Price</th>
                      <th className="text-left p-3">Duration</th>
                      <th className="text-left p-3">Status</th>
                      <th className="text-left p-3">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {subscriptions.length === 0 ? (
                      <tr>
                        <td colSpan="6" className="p-3 text-center text-gray-500">No subscriptions found</td>
                      </tr>
                    ) : (
                      subscriptions.map(sub => {
                        const status = String(sub.status || '').toLowerCase();
                        return (
                          <tr key={sub._id} className="border-b hover:bg-gray-50">
                            <td className="p-3">{sub.userId?.username || 'N/A'}</td>
                            <td className="p-3">{sub.plan}</td>
                            <td className="p-3">₹{sub.price}</td>
                            <td className="p-3">{sub.months} month(s)</td>
                            <td className="p-3">
                              <span className={`px-2 py-1 rounded text-xs font-semibold ${
                                status === 'active' ? 'bg-green-100 text-green-700' :
                                status === 'pending' ? 'bg-yellow-100 text-yellow-700' :
                                status === 'rejected' ? 'bg-red-100 text-red-700' :
                                (status === 'cancelled' || status === 'canceled') ? 'bg-gray-100 text-gray-700' :
                                'bg-gray-100 text-gray-700'
                              }`}>
                                {(status || 'pending').toUpperCase()}
                              </span>
                            </td>
                            <td className="p-3">
                              <div className="flex gap-2">
                                {status === 'pending' && (
                                  <>
                                    <button 
                                      onClick={() => handleApproveSubscription(sub._id)}
                                      className="bg-blue-500 text-white px-3 py-1 rounded text-xs hover:bg-blue-600"
                                    >
                                      Approve
                                    </button>
                                    <button
                                      onClick={() => openConfirmModal(sub._id, 'rejected', 'Reject subscription', 'Are you sure you want to reject this subscription? This action can be reverted by marking pending.')}
                                      className="bg-red-500 text-white px-3 py-1 rounded text-xs hover:bg-red-600"
                                    >
                                      Reject
                                    </button>
                                  </>
                                )}

                                {status === 'active' && (
                                  <>
                                    <button
                                      onClick={() => openConfirmModal(sub._id, 'cancelled', 'Cancel subscription', 'Cancel this active subscription? Users will lose access until reactivated.')}
                                      className="bg-yellow-500 text-white px-3 py-1 rounded text-xs hover:bg-yellow-600"
                                    >
                                      Cancel
                                    </button>
                                  </>
                                )}

                                {(status === 'rejected' || status === 'cancelled' || status === 'canceled' || status === 'expired') && (
                                  <>
                                    <button
                                      onClick={() => handleChangeSubscriptionStatus(sub._id, 'pending')}
                                      className="bg-gray-500 text-white px-3 py-1 rounded text-xs hover:bg-gray-600"
                                    >
                                      Mark Pending
                                    </button>
                                    <button
                                      onClick={() => handleDeleteSubscription(sub._id)}
                                      className="bg-red-600 text-white px-3 py-1 rounded text-xs hover:bg-red-700"
                                    >
                                      Delete
                                    </button>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {selectedTab === "vendors" && (
          <>
            {/* Vendor Management Section */}
            <div className="bg-white rounded-lg shadow-lg p-6 mb-6">
              <h2 className="text-2xl font-bold text-gray-800 mb-4 flex items-center gap-2">
                🏪 Manage Vendor Status
              </h2>
              
              <div className="flex flex-col sm:flex-row gap-4 mb-4">
                <div className="flex-1">
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Select Vendor</label>
                  <select 
                    value={vendorFormData.vendorId}
                    onChange={(e) => setVendorFormData({...vendorFormData, vendorId: e.target.value})}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6AA200]"
                  >
                    <option value="">-- Select vendor --</option>
                    {vendors.map(v => (
                      <option key={v._id} value={v._id}>
                        {v.CompanyName || v.username || v.email}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex-1">
                  <label className="block text-sm font-semibold text-gray-700 mb-2">Status</label>
                  <select 
                    value={vendorFormData.status}
                    onChange={(e) => setVendorFormData({...vendorFormData, status: e.target.value})}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-[#6AA200]"
                  >
                    <option value="approved">✅ Approved</option>
                    <option value="pending">⏳ Pending</option>
                    <option value="rejected">❌ Rejected</option>
                    <option value="suspended">🚫 Suspended</option>
                  </select>
                </div>
              </div>

              <button 
                onClick={handleUpdateVendorStatus}
                disabled={isProcessing}
                className="bg-[#6AA200] hover:bg-[#507a00] disabled:opacity-50 text-white px-6 py-3 rounded-lg font-semibold transition"
              >
                {isProcessing ? '⏳ Updating...' : '✅ Update Vendor Status'}
              </button>
            </div>

            {/* Message */}
            {message && (
              <div className={`p-4 rounded-lg mb-6 ${
                messageType === 'success' 
                  ? 'bg-green-50 border-l-4 border-green-500 text-green-800' 
                  : 'bg-red-50 border-l-4 border-red-500 text-red-800'
              }`}>
                {message}
              </div>
            )}

            {/* Vendors List */}
            <div className="bg-white rounded-lg shadow-lg p-6">
              <h3 className="text-xl font-bold text-gray-800 mb-4">All Vendors</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-[#6AA200] border-b">
                      <th className="text-left p-3">Company Name</th>
                      <th className="text-left p-3">Email</th>
                      <th className="text-left p-3">Phone</th>
                      <th className="text-left p-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {vendors.length === 0 ? (
                      <tr>
                        <td colSpan="4" className="p-3 text-center text-gray-500">No vendors found</td>
                      </tr>
                    ) : (
                      vendors.map(vendor => (
                        <tr key={vendor._id} className="border-b hover:bg-gray-50">
                          <td className="p-3 font-medium">{vendor.CompanyName || vendor.username}</td>
                          <td className="p-3">{vendor.email}</td>
                          <td className="p-3">{vendor.phone || 'N/A'}</td>
                          <td className="p-3">
                            <span className={`px-2 py-1 rounded text-xs font-semibold ${
                              vendor.status === 'approved' ? 'bg-green-100 text-green-700' :
                              vendor.status === 'pending' ? 'bg-yellow-100 text-yellow-700' :
                              vendor.status === 'rejected' ? 'bg-red-100 text-red-700' :
                              vendor.status === 'suspended' ? 'bg-orange-100 text-orange-700' :
                              'bg-gray-100 text-gray-700'
                            }`}>
                              {vendor.status?.toUpperCase() || 'PENDING'}
                            </span>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

      </div>

      {/* Footer */}
      {confirmModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className="absolute inset-0 bg-black/40" onClick={closeConfirmModal}></div>
          <div className="bg-white rounded-lg shadow-lg p-6 z-10 w-full max-w-md">
            <h3 className="text-lg font-bold mb-2">{confirmModalData.title}</h3>
            <p className="text-sm text-gray-700 mb-4">{confirmModalData.message}</p>
            <div className="flex justify-end gap-3">
              <button onClick={closeConfirmModal} className="px-4 py-2 rounded bg-gray-200">Cancel</button>
              <button onClick={confirmModalConfirm} className="px-4 py-2 rounded bg-red-600 text-white">Confirm</button>
            </div>
          </div>
        </div>
      )}
      <footer className="bg-white text-center py-3 sm:py-4 mt-6 sm:mt-10 text-gray-600 text-xs sm:text-sm shadow-inner">
        © 2025 Cravvio — Admin Control Center | Manage Smart. Lead Efficiently.
      </footer>
    </div>
  );
};

export default AdminDashboard;
