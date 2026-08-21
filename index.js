require('dotenv').config();

const port = process.env.PORT || 4000;
const express = require("express");
const app = express();
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const multer = require("multer");
const path = require("path");
const cors = require("cors");

const mongoUri = process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/e-commerce";
const jwtSecret = process.env.JWT_SECRET || "secret_ecom";
const backendBaseUrl = process.env.BACKEND_URL || `http://localhost:${port}`;
const allowedOrigins = (process.env.CORS_ORIGINS || `http://localhost:${port},http://127.0.0.1:${port}`).split(',').map(origin => origin.trim()).filter(Boolean);

app.use(express.json());
app.use(cors({
    origin: function (origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        return callback(new Error(`CORS blocked for ${origin}`));
    },
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'auth-token', 'admin-token']
}));

// Database Connection With MongoDB
mongoose.connect(mongoUri)
.then(() => {
    console.log("MongoDB connected successfully");
    app.listen(port, (error)=>{
        if (!error) {
            console.log("Server is running on Port " + port)
        } else {
            console.log("Error : " + error)
        }
    });
})
.catch((error) => {
    console.error("MongoDB connection error:", error);
    process.exit(1);
});

// API Creation

app.get("/", (req, res)=>{
    res.send("Express App is Running")
})


// Image Storage Engine

const { v2: cloudinary } = require('cloudinary');
const { CloudinaryStorage } = require('multer-storage-cloudinary');

cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
});

const storage = new CloudinaryStorage({
    cloudinary: cloudinary,
    params: {
        folder: 'ecommerce_products',
        allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
    },
});

const upload = multer({ storage: storage });

app.post("/upload", upload.single('product'), (req, res) => {
    res.json({
        success: 1,
        image_url: req.file.path // Cloudinary otomatis kasih URL lengkap di sini
    });
});

// Schema for Creating Products

const Product = mongoose.model("Product", {
    id:{
        type: Number,
        required: true,
    },
    name:{
        type: String,
        required: true,
    },
    image:{
        type: String,
        required: true,
    },
    category:{
        type: String,
        required: true,
    },
    new_price:{
        type: Number,
        required: true,
    },
    date:{
        type: Date,
        default:Date.now,
    },
    stock:{
        type: Number,
        required: true,
        default: 0
    },
})

app.post('/addproduct', async (req, res)=>{
    let products = await Product.find({});
    let id;
    if(products.length>0) {
        let last_product_array = products.slice(-1);
        let last_product = last_product_array[0];
        id = last_product.id+1;
    } else {
        id=1;
    }
    const product = new Product({
        id:id,
        name:req.body.name,
        image:req.body.image,
        category:req.body.category,
        new_price:req.body.new_price,
        old_price:req.body.old_price,
        stock: req.body.stock
    });
    console.log(product);
    await product.save();
    console.log("Saved");
    res.json({
        success:true,
        name:req.body.name,
    })
})

// Creating API for Deleting Products

app.post('/removeproduct', async (req, res)=>{
    await Product.findOneAndDelete({id:req.body.id});
    console.log("Removed");
    res.json({
        success: true,
        name: req.body.name,
    })
})

// Creating API for getting all products

app.get('/allproducts', async (req, res)=>{
    let products = await Product.find({});
    console.log("All Products Fetched");
    res.send(products);
})

// Endpoint untuk update product
app.post('/updateproduct', async (req, res) => {
    try {
        const { id, new_price, old_price, stock } = req.body;

        // Cari product by id (id adalah product id, bukan _id)
        const product = await Product.findOne({ id: id });
        if (!product) {
            return res.status(404).json({ success: false, message: "Product not found" });
        }

        // Update field yang diinginkan
        if (new_price !== undefined) {
            product.new_price = new_price;
        }
        if (old_price !== undefined) {
            product.old_price = old_price;
        }
        if (stock !== undefined) {
            product.stock = stock;
        }

        await product.save();

        res.json({ 
            success: true, 
            message: "Product updated successfully",
            product: product
        });
    } catch (error) {
        console.error("Error updating product:", error);
        res.status(500).json({ success: false, message: "Internal server error" });
    }
});

// Schema Creating for User model

const Users = mongoose.model('Users', {
    name:{
        type: String,
        required: true
    },
    email:{
        type: String,
        unique: true,
        required: true
    },
    nohp:{
        type: String,
        required: true
    },
    password:{
        type: String,
        required: true
    },
    cartData:{
        type:Object,
    },
    date:{
        type:Date,
        default:Date.now,
    },
})

// Creating Endpoint for registering the user
app.post('/signup', async (req, res) => {
    
    let check = await Users.findOne({email:req.body.email});
    if(check) {
        return res.status(400).json({success:false, error:"Existing user found with same email address"})
    }
    let cart = {};
    for (let i = 0; i < 300; i++) {
        cart[i] = 0;
    }
    const user = new Users({
        name:req.body.username,
        email:req.body.email,
        nohp:req.body.nohp,
        password:req.body.password,
        cartData:cart,
    })

    await user.save();

    const data = {
        user:{
            id:user.id
        }
    }

    const token = jwt.sign(data, 'secret_ecom');
    res.json({success:true, token})
})

// Creating Endpoint for user login
app.post('/login', async (req, res) => {
    let user = await Users.findOne({email:req.body.email});
    if(user) {
        const passCompare = req.body.password === user.password;
        if(passCompare) {
            const data = {
                user:{
                    id:user.id
                }
            }
            const token = jwt.sign(data, jwtSecret);
            res.json({success:true, token})
        } else {
        res.json({success:false, errors:"Wrong Password"})
        }
    } else {
        res.json({success:false, errors:"User not found"})
    }
})

// Creating Endpoint for new Collection Data
app.get('/newcollections', async (req, res) => {
    let products = await Product.find({});
    let newcollection = products.slice(1).slice(-8);
    console.log("NewCollection Fetched")
    res.send(newcollection);
})

// Creating Endpoint for popular products
app.get('/popular', async (req, res) => {
    let products = await Product.find({});
    let popular = products.slice(0,4);
    console.log("Popular Fetched");
    res.send(popular)
})

// Creating Middleware to fetch user
    const fetchUser = async (req, res, next) => {
        const token = req.header('auth-token');
        if (!token) {
            res.status(401).send({error:'Please authenticate using the valid token'})
        } else {
            try {
                const data = jwt.verify(token, jwtSecret);
                req.user = data.user;
                next();
            } catch (error) {
                res.status(401).send({error:'Please authenticate using the valid token'})
            }
        }
    }

// Creating Endpoint for adding products in cartdata
app.post('/addtocart', fetchUser, async (req, res) => {
    console.log("Added", req.body.itemId);
    let userData = await Users.findOne({_id:req.user.id});
    userData.cartData[req.body.itemId] += 1;
    await Users.findOneAndUpdate({_id:req.user.id},{cartData:userData.cartData});
    res.send("Added")
})

// Creating Endpoint to remove product from cartData
app.post('/removefromcart', fetchUser, async (req, res) => {
    console.log("Removed", req.body.itemId);
    let userData = await Users.findOne({_id:req.user.id});
    if(userData.cartData[req.body.itemId]>0)
    userData.cartData[req.body.itemId] -= 1;
    await Users.findOneAndUpdate({_id:req.user.id},{cartData:userData.cartData});
    res.send("Removed")
})

// Creating Endpoint to get cartData
app.post('/getcart', fetchUser, async (req, res) => {
    console.log("GetCart");
    let userData = await Users.findOne({_id:req.user.id});
    res.json(userData.cartData);
})

// Creating Endpoint to Clear Cart
app.post('/clearcart', fetchUser, async (req, res) => {
    try {
        console.log("Clearing cart for user:", req.user.id);
        
        // Buat keranjang kosong dengan semua item 0
        const emptyCart = {};
        for (let i = 0; i <= 300; i++) {
            emptyCart[i] = 0;
        }
        
        // Update cartData pengguna di database
        const result = await Users.findByIdAndUpdate(
            req.user.id,
            { $set: { cartData: emptyCart } },
            { new: true }
        );
        
        if (!result) {
            return res.status(404).json({ 
                success: false, 
                message: "User not found" 
            });
        }
        
        console.log("Cart cleared successfully");
        res.json({ 
            success: true,
            cartData: emptyCart
        });
    } catch (error) {
        console.error("Error clearing cart:", error);
        res.status(500).json({ 
            success: false, 
            message: "Internal server error" 
        });
    }
});

// Riwayat Transaksi
const Transaction = mongoose.model("Transaction", {
    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Users',
        required: true
    },
    userPhone: { // Tambahkan field untuk nomor telepon
        type: String,
        required: true
    },
    items: [{
        productId: Number,
        name: String,
        quantity: Number,
        price: Number
    }],
    totalAmount: Number,
    bank: String,
    address: {
        street: String,
        city: String,
        province: String,
        postalCode: String,
        notes: String
    },
    date: {
        type: Date,
        default: Date.now
    },
    status: {
        type: String,
        default: 'pending'
    }
});

// Endpoint untuk menyimpan transaksi
app.post('/create-transaction', fetchUser, async (req, res) => {
    try {
        const { items, totalAmount, bank, address } = req.body;
        
        // Dapatkan user data untuk mendapatkan nomor telepon
        const user = await Users.findById(req.user.id);
        if (!user) {
            return res.status(404).json({
                success: false,
                message: "User not found"
            });
        }

        for (const item of items) {
            const product = await Product.findOne({ id: item.productId });
            if (product) {
                if (product.stock < item.quantity) {
                    return res.status(400).json({
                        success: false,
                        message: `Stok tidak cukup untuk produk ${product.name}`
                    });
                }
                product.stock -= item.quantity;
                await product.save();
            }
        }
        
        const transaction = new Transaction({
            userId: req.user.id,
            userPhone: user.nohp, // Simpan nomor telepon
            items,
            totalAmount,
            bank,
            address
        });
        
        await transaction.save();
        
        res.json({
            success: true,
            transactionId: transaction._id
        });
    } catch (error) {
        console.error("Error creating transaction:", error);
        res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
});

app.get('/get-transactions', fetchUser, async (req, res) => {
    try {
        const transactions = await Transaction.find({ userId: req.user.id }).sort({ date: -1 });
        res.json({
            success: true,
            transactions
        });
    } catch (error) {
        console.error("Error fetching transactions:", error);
        res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
});

app.post('/cancel-transaction', fetchUser, async (req, res) => {
    try {
        const { transactionId } = req.body;
        
        // Periksa apakah transaksi ada dan milik user
        const transaction = await Transaction.findOne({ 
            _id: transactionId, 
            userId: req.user.id 
        });
        
        if (!transaction) {
            return res.status(404).json({ 
                success: false, 
                message: "Transaksi tidak ditemukan" 
            });
        }
        
        // Hanya transaksi pending yang bisa dibatalkan
        if (transaction.status !== 'pending') {
            return res.status(400).json({ 
                success: false, 
                message: "Hanya transaksi pending yang dapat dibatalkan" 
            });
        }
        
        // Update status transaksi menjadi cancelled
        const result = await Transaction.findByIdAndUpdate(
            transactionId,
            { $set: { status: 'cancelled' } },
            { new: true }
        );
        
        res.json({ 
            success: true,
            message: "Transaksi berhasil dibatalkan",
            transaction: result
        });
    } catch (error) {
        console.error("Error cancelling transaction:", error);
        res.status(500).json({ 
            success: false, 
            message: "Internal server error" 
        });
    }
});

app.get('/alltransactions', async (req, res) => {
    try {
        const transactions = await Transaction.find({}).sort({ date: -1 });
        res.json({
            success: true,
            transactions
        });
    } catch (error) {
        console.error("Error fetching transactions:", error);
        res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
});

app.post('/update-transaction-status', async (req, res) => {
    try {
        const { transactionId, status } = req.body;
        
        // Validasi status
        const validStatus = ['pending', 'processing', 'completed', 'cancelled'];
        if (!validStatus.includes(status)) {
            return res.status(400).json({
                success: false,
                message: "Invalid status"
            });
        }
        
        const updatedTransaction = await Transaction.findByIdAndUpdate(
            transactionId,
            { $set: { status } },
            { new: true }
        );
        
        if (!updatedTransaction) {
            return res.status(404).json({
                success: false,
                message: "Transaction not found"
            });
        }
        
        res.json({
            success: true,
            transaction: updatedTransaction
        });
    } catch (error) {
        console.error("Error updating transaction status:", error);
        res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
});

app.get('/laporanpenjualan', async (req, res) => {
    try {
        const { year, month, startDate, endDate } = req.query;
        
        // Build date filter
        let dateFilter = {};
        if (year && month) {
            // Filter by specific month
            const start = new Date(year, month - 1, 1);
            const end = new Date(year, month, 0, 23, 59, 59);
            dateFilter = { date: { $gte: start, $lte: end } };
        } else if (startDate && endDate) {
            // Filter by custom date range
            const start = new Date(startDate);
            const end = new Date(endDate);
            end.setHours(23, 59, 59, 999);
            dateFilter = { date: { $gte: start, $lte: end } };
        } else {
            // Default: current month
            const now = new Date();
            const start = new Date(now.getFullYear(), now.getMonth(), 1);
            const end = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
            dateFilter = { date: { $gte: start, $lte: end } };
        }

        // Get transactions with date filter
        const transactions = await Transaction.find({
            ...dateFilter,
            status: { $in: ['completed', 'processing'] } // Only count successful transactions
        });

        // Calculate summary statistics
        const totalRevenue = transactions.reduce((sum, t) => sum + t.totalAmount, 0);
        const totalTransactions = transactions.length;
        const averageOrderValue = totalTransactions > 0 ? totalRevenue / totalTransactions : 0;

        // Calculate product sales
        const productSales = {};
        let totalItemsSold = 0;

        transactions.forEach(transaction => {
            transaction.items.forEach(item => {
                const productId = item.productId;
                if (!productSales[productId]) {
                    productSales[productId] = {
                        name: item.name,
                        quantity: 0,
                        revenue: 0
                    };
                }
                productSales[productId].quantity += item.quantity;
                productSales[productId].revenue += item.quantity * item.price;
                totalItemsSold += item.quantity;
            });
        });

        // Get top products
        const topProducts = Object.values(productSales)
            .sort((a, b) => b.revenue - a.revenue)
            .slice(0, 10);

        // Payment method breakdown
        const paymentMethods = {};
        transactions.forEach(transaction => {
            const method = transaction.bank;
            paymentMethods[method] = (paymentMethods[method] || 0) + 1;
        });

        // Monthly trend (last 6 months)
        const monthlyTrend = [];
        const currentDate = new Date();
        for (let i = 5; i >= 0; i--) {
            const date = new Date(currentDate.getFullYear(), currentDate.getMonth() - i, 1);
            const monthStart = new Date(date.getFullYear(), date.getMonth(), 1);
            const monthEnd = new Date(date.getFullYear(), date.getMonth() + 1, 0, 23, 59, 59);
            
            const monthTransactions = await Transaction.find({
                date: { $gte: monthStart, $lte: monthEnd },
                status: { $in: ['completed', 'processing'] }
            });
            
            const monthRevenue = monthTransactions.reduce((sum, t) => sum + t.totalAmount, 0);
            
            monthlyTrend.push({
                month: date.toLocaleDateString('id-ID', { month: 'short', year: 'numeric' }),
                revenue: monthRevenue,
                transactions: monthTransactions.length
            });
        }

        res.json({
            success: true,
            report: {
                summary: {
                    totalRevenue,
                    totalTransactions,
                    averageOrderValue,
                    totalItemsSold
                },
                topProducts,
                paymentMethods,
                monthlyTrend,
                transactions // Include raw transactions for export
            }
        });

    } catch (error) {
        console.error("Error generating sales report:", error);
        res.status(500).json({
            success: false,
            message: "Internal server error"
        });
    }
});

app.get('/api/data', (req, res) => {
  res.json({ message: "Hello from backend!" });
});

app.listen(port, (error)=>{
    if (!error) {
        console.log("Server is running on Port " + port)
    } else {
        console.log("Error : " + error)
    }
})