# Privacy

Opening Bell is built to help a school meet its duties under FERPA. **Software can't be "FERPA compliant" or "FERPA certified" by itself.** Compliance depends on the school's approval, agreements and habits. This page says what the app does and what it can't do. It isn't legal advice.

## What is kept
| What | How it is stored | Who can see it |
|---|---|---|
| Student's name, as typed | Encrypted (AES-256-GCM), plus a keyed hash used to find it at sign-in | That student and their own teacher |
| Student's PIN | One-way hash (scrypt) | Nobody |
| Nickname such as "Cosmic Otter" | Plain text | The student, their teacher, and classmates if the ranking is on |
| Pretend trades, holdings, watchlist, display settings, language picked | Plain text, linked to a random id | The student. The teacher sees trades and holdings, and can export all of it. |
| How each student invests (number of investments and trades, spread-out score, percent in cash and in the biggest holding, owns crypto or a fund) | Worked out when needed, not stored | Classmates, as lettered points without names, nicknames or returns, only if the teacher shares it and 5 or more have traded |
| Reasons written for trades | Encrypted | The student and their teacher |
| Teacher's name and email | Plain text | That teacher |
| Teacher's password | One-way hash (scrypt) | Nobody |
| Sign-in sessions | Hash of a random token, with start and end times | Nobody |
| Network address | Keyed hash, only for limiting sign-in tries. Expires within an hour and is erased at a later sign-in. | Nobody |
| Teacher activity log | Plain text, nicknames only | That teacher |

The app doesn't ask for student email, ID number, birth date, photo, grades or location. It has no ads, trackers or outside scripts.

**The person who runs the server** holds the encryption key and the database, so they could read everything. Choose that person, and any hosting company, with care.

## What leaves the server
Only ticker symbols and the text typed in the stock search box go to the price feed. They are sent by our server, not the student's browser, with nothing about who asked. Students should not type personal details into the search box.

## How long it is kept
Records stay until a teacher deletes the student, the class, or their own account. Deleting is immediate and permanent in the live database. The app doesn't delete anything on a schedule, so **delete classes when the term ends**. Copies can stay in database backups until those expire.
Sessions end after 12 hours for students and 7 days for teachers.

## Requests to see, fix or delete a record
From a student's page a teacher can download everything kept about that student, correct the name, or delete the record. The activity log notes when a teacher opens, changes, exports or deletes a student's record. If that record is deleted, the log keeps the nickname but not the link.

## What the school must do
- **Approve the app first.** Ask your district before using it with real students.
- **Have a written data agreement** with any company that hosts the app or its database, as FERPA's "school official" exception needs. Colorado's Student Data Transparency and Security Act adds rules for contracts, public notice and breach handling. Your district's privacy lead will know the process.
- **Children under 13:** COPPA applies. The school or parents must give consent before they use it.
- Cover requests from parents and students to see records, and have a plan for a breach.
- Use HTTPS, limit who can reach the server, keep `DATA_KEY` secret, and set how long backups last.
- **Names in downloads are no longer protected by the app.** Use the version without names unless you need them, and store files where your school allows.
- Turn on "hide names" before projecting. In a small class, people may guess who a nickname belongs to. Turn the ranking off if that is a worry. The same goes for sharing class data on the Math page: a student who knows a friend's number of trades could pick out their point.

## Limits to know about
- A 6-digit PIN is weaker than a password. Five wrong tries lock the account for about five minutes, and teachers can reset PINs.
- Someone with the class code can learn that a name is already taken in that class when they try to join with it. Close joining once everyone is in.
- On shared computers, students should sign out. The device remembers only colors, spacing and language, and signing out clears the language.
