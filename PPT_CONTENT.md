# Web Presentation / Project PPT Format (PG Finder)

Use this as ready-to-copy slide content in the exact format requested.

## 1. Title Slide
- Project Title: PG Finder - Web-Based PG Discovery and Owner Management System
- Student Name(s): [Add your names]
- Guide Name: [Add guide name]
- College Name: [Add college name]
- Academic Year: 2025-2026

## 2. Objective
- To build a single web platform for students to find PG accommodations easily.
- To reduce manual effort and dependency on brokers.
- To provide secure login and role-based dashboards for students and PG owners.
- To enable owners to add and manage PG listings online.

## 3. Problem Statement
- PG information is scattered across local contacts and social media.
- Students cannot easily compare rent, facilities, and location.
- Owners do not have a simple digital system to manage listings.
- Existing process is time-consuming, manual, and less reliable.

## 4. Proposed Solution
- Develop a full-stack web application called PG Finder.
- Provide category-based listing discovery (boys/girls).
- Provide owner dashboard to create and delete listings.
- Integrate MongoDB-backed APIs for authentication, listings, and contact enquiries.
- Add health monitoring and reconnect support for better reliability.

## 5. Scope
- Useful for students searching PG in cities like Pune and Karad.
- Useful for PG owners to manage inventory digitally.
- Can be extended for hostel booking and wider city coverage.
- Can be used by colleges as a student accommodation support portal.

## 6. Technology Stack
Frontend:
- HTML
- CSS
- JavaScript

Backend:
- Node.js
- Express.js

Database:
- MongoDB

Libraries:
- bcryptjs
- jsonwebtoken
- dotenv
- mongodb

Tools:
- VS Code
- GitHub
- npm
- PM2

## 7. System Architecture
Diagram flow:
- Frontend (HTML/CSS/JS pages)
- Backend (Express API in server.js)
- Database (MongoDB collections)

Request flow:
1. User sends request from browser.
2. Backend validates request and authentication.
3. MongoDB stores or retrieves data.
4. API response is returned to frontend.

## 8. Working / Methodology
1. User opens homepage and registers or logs in.
2. System verifies credentials and generates JWT token.
3. Student can browse PG listings using filters.
4. Owner can add and delete PG listings from dashboard.
5. Contact form submissions are stored in database.
6. Dashboard overview shows key counts and recent enquiries.

## 9. Features
- Secure registration and login (owner/student roles).
- Role-based redirection to owner and student dashboards.
- Public listing APIs with category and search support.
- Owner listing management (add/delete).
- Contact enquiry API.
- Health endpoint for server and DB status.
- Input validation for phone, email, rating, price, and location URL.

## 10. Results / Output
Suggested screenshots to add:
- Homepage
- Listings page
- Signup/Login page
- Owner dashboard
- Student dashboard

Measured project data (seeded dataset):
- Total listings: 12
- Category split: 6 boys and 6 girls
- City split: 8 Pune and 4 Karad
- Rent range: Rs. 2,500 to Rs. 7,000
- Average rent: Rs. 4,070.83
- Average rating: 3.89 out of 5

## 11. Advantages
- Easy to use and time-saving platform.
- Better transparency in rent and facilities comparison.
- Secure authentication and role-based access.
- Scalable API-based architecture.
- Owners can manage listings without technical complexity.

## 12. Limitations
- Internet connection is required.
- Full functionality depends on MongoDB connectivity.
- No online booking/payment module yet.
- No review/rating moderation panel yet.
- Currently focused on limited city-level data.

## 13. Future Scope
- Add booking request and approval workflow.
- Add payment gateway integration.
- Add verified listings and review moderation.
- Add advanced filters (location radius, amenities score).
- Add notifications via email/SMS/WhatsApp.
- Expand to more cities and institutions.

## 14. Conclusion
- PG Finder addresses real accommodation discovery challenges.
- The project demonstrates full-stack implementation with secure auth and database integration.
- It is practical for real-world use and ready for future feature expansion.

## 15. References
- Node.js documentation: https://nodejs.org/docs/latest/api/
- Express documentation: https://expressjs.com/
- MongoDB documentation: https://www.mongodb.com/docs/
- JWT introduction: https://jwt.io/introduction
- bcryptjs package: https://www.npmjs.com/package/bcryptjs

