backend architecture: 

backend/
│
├── src/
│   ├── config/
│   │   └── database.js
│   │
│   ├── routes/
│   │   ├── userRoutes.js
│   │   ├── productRoutes.js
│   │   ├── orderRoutes.js
│   │   └── authRoutes.js
│   │
│   ├── controllers/
│   │   ├── userController.js
│   │   ├── productController.js
│   │   ├── orderController.js
│   │   └── authController.js
│   │
│   ├── services/
│   │   ├── userService.js
│   │   ├── productService.js
│   │   └── orderService.js
│   │
│   ├── models/
│   │   ├── User.js
│   │   ├── Product.js
│   │   └── Order.js
│   │
│   ├── middleware/
│   │   ├── authMiddleware.js
│   │   └── errorMiddleware.js
│   │
│   ├── utils/
│   │
│   ├── dbSeed.js
│   └── app.js

Backend commands: 
node backend/src/config/dbArchitecture.js (make the architecture in the mongodb online)
node backend/dbSeed.js     (Database seeding)