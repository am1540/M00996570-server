var express = require("express");
var cors = require("cors");
var path = require("path");

require("dotenv").config({ path: "./config.env" });

var app = express();

app.use(cors());
app.use(express.json());

app.use(function(request, response, next) {
    console.log("Incoming " + request.method + " request to " + request.url);
    next();
});

var publicPath = path.resolve(__dirname, "staticFiles");
app.use("/images", express.static(publicPath));

const { MongoClient, ObjectId } = require("mongodb");
const uri = process.env.MONGODB_PREFIX +
            process.env.MONGODB_USERNAME + ":" +
            process.env.MONGODB_PASSWORD +
            process.env.MONGODB_URL;

const client = new MongoClient(uri);
let db;

async function connectToMongoDB() {
    try {
        await client.connect();
        db = client.db("AfterSchoolClub");
        console.log("You successfully connected to MongoDB Atlas!");
    } catch (err) {
        console.dir(err);
    }
}
connectToMongoDB();

app.get("/lessons", async function(request, response) {
    try {
        let collection = db.collection("lessons");
        let results = await collection.find({}).toArray();
        response.send(results);
    } catch (err) {
        response.status(500).send("Error fetching lessons from database");
    }
});

// Bonus Task 8.4: only lessons with at least 1 space available
app.get("/altlessons", async function(request, response) {
    try {
        let collection = db.collection("lessons");
        let results = await collection.find({ availability: { $gt: 0 } }).toArray();
        response.send(results);
    } catch (err) {
        response.status(500).send("Error fetching available lessons");
    }
});

// Challenge 1: search lessons on the back-end across fields
app.get("/search", async function(request, response) {
    try {
        let searchText = "";
        if (request.query.q) {
            searchText = request.query.q.toLowerCase().trim();
        }

        let collection = db.collection("lessons");
        let allLessons = await collection.find({}).toArray();

        if (searchText === "") {
            response.send(allLessons);
            return;
        }

        let matchingLessons = [];
        for (let i = 0; i < allLessons.length; i++) {
            let lesson = allLessons[i];
            let subjectMatch = String(lesson.subject || "").toLowerCase().includes(searchText);
            let locationMatch = String(lesson.location || "").toLowerCase().includes(searchText);
            let priceMatch = String(lesson.price || "").toLowerCase().includes(searchText);
            let spacesMatch = String(lesson.availability || "").toLowerCase().includes(searchText);
            let teacherMatch = String(lesson.teacher || "").toLowerCase().includes(searchText);

            if (subjectMatch || locationMatch || priceMatch || spacesMatch || teacherMatch) {
                matchingLessons.push(lesson);
            }
        }

        response.send(matchingLessons);
    } catch (err) {
        response.status(500).send("Error searching lessons");
    }
});

// Challenge 2: get teachers list
app.get("/teachers", async function(request, response) {
    try {
        let teachersCollection = db.collection("teachers");
        let teachers = await teachersCollection.find({}).toArray();
        response.send(teachers);
    } catch (err) {
        response.status(500).send("Error fetching teachers");
    }
});

// Challenge 2: get lessons taught by a chosen teacher
app.get("/lessons/teacher/:teacherName", async function(request, response) {
    try {
        let chosenTeacher = decodeURIComponent(request.params.teacherName);
        let lessonsCollection = db.collection("lessons");
        let allLessons = await lessonsCollection.find({}).toArray();

        let filtered = [];
        for (let i = 0; i < allLessons.length; i++) {
            if (allLessons[i].teacher === chosenTeacher) {
                filtered.push(allLessons[i]);
            }
        }

        response.send(filtered);
    } catch (err) {
        response.status(500).send("Error fetching lessons for teacher");
    }
});

// Challenge 3: enrolment count for a given lesson id
app.get("/enrolment/:lessonid", async function(request, response) {
    try {
        let lessonId = Number(request.params.lessonid);
        let ordersCollection = db.collection("orders");
        let allOrders = await ordersCollection.find({}).toArray();

        let enrolledCount = 0;
        for (let i = 0; i < allOrders.length; i++) {
            let orderLessons = allOrders[i].lessons || [];
            for (let j = 0; j < orderLessons.length; j++) {
                if (Number(orderLessons[j]) === lessonId) {
                    enrolledCount++;
                }
            }
        }

        response.send({
            lessonId: lessonId,
            enrolment: enrolledCount
        });
    } catch (err) {
        response.status(500).send("Error calculating enrolment");
    }
});

app.post("/orders", async function(request, response) {
    try {
        var body = request.body;
        let collection = db.collection("orders");
        let result = await collection.insertOne(body);
        console.log("Order received from: " + body.name);
        response.send(result);
    } catch (err) {
        response.status(500).send("Error saving order to database");
    }
});

// Bonus Task 8.5: insert order only if phone number is not already in orders
app.post("/altorders", async function(request, response) {
    try {
        var body = request.body;
        let collection = db.collection("orders");
        let existingOrder = await collection.findOne({ phone: body.phone });

        if (existingOrder) {
            response.status(400).send({ message: "An order with this phone number already exists." });
            return;
        }

        let result = await collection.insertOne(body);
        console.log("Unique phone order received from: " + body.name);
        response.send(result);
    } catch (err) {
        response.status(500).send("Error saving order to database");
    }
});

app.put("/lessons/:_id", async function(request, response) {
    try {
        let collection = db.collection("lessons");
        let tempid = request.params._id;
        const query = { _id: new ObjectId(tempid) };
        const updates = {
            $set: request.body
        };
        let result = await collection.updateOne(query, updates);
        response.send(result);
        console.log("Lesson updated:", result);
    } catch (err) {
        response.status(500).send("Error updating lesson in database");
    }
});

app.delete("/orders/:id", async function(request, response) {
    try {
        let collection = db.collection("orders");
        const query = { _id: new ObjectId(request.params.id) };
        let result = await collection.deleteOne(query);
        response.status(200).send(result);
        console.log("Order deleted:", result);
    } catch (err) {
        response.status(500).send("Error deleting order from database");
    }
});

app.use(function(request, response) {
    response.status(404).send("Page not found!");
});

const port = process.env.PORT || 3000;
app.listen(port, function() {
    console.log("App started on port " + port);
});