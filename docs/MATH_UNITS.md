# Math units

The **Math** tab on each class page, and the **Math** page for students, work alongside Illustrative Mathematics Grade 8, Units 5 and 6. Lesson titles come from the
[Unit 5](https://im.kendallhunt.com/MS/teachers/3/5/index.html) and [Unit 6](https://im.kendallhunt.com/MS/teachers/3/6/index.html) outlines.
The questions are our own. Illustrative Mathematics hasn't reviewed or endorsed this app.

The teacher's tab is made to be shown on the board: points are lettered, with no names or nicknames, and Unit 6 stays closed until 5 students have traded.

## Unit 5: Functions and Volume
| Lessons | In the app |
|---|---|
| 1 Inputs and Outputs; 2 Introduction to Functions | Price as a function of the day, and the reverse question |
| 3 Equations for Functions; 4 Tables, Equations, and Graphs; 7 Connecting Representations | Account value: equation, graph, and "View as table" |
| 5 and 6 More Graphs of Functions | Where a price rises and falls |
| 8 Linear Functions | Account = shares x price + cash. Slope is shares, y-intercept is cash |
| 9 Linear Models; 10 Piecewise Linear Functions | "Straight pieces" drawn over a real price, with each rate of change |
| 11 to 22 Volume | No honest match, so nothing here |

## Unit 6: Associations in Data
| Lessons | In the app |
|---|---|
| 1 Organizing Data; 2 Plotting Data | "View as table" beside the scatter plot. Students choose x and y |
| 3 What a Point in a Scatter Plot Means | Tap a point to read both numbers |
| 4 Fitting a Line to Data | Move our line, see the average distance, predict, then compare with the computer's line |
| 5 Describing Trends in Scatter Plots; 6 The Slope of a Fitted Line | The slope as a sentence. Positive, negative or no clear linear association |
| 7 Observing More Patterns; 8 Analyzing Bivariate Data | Questions on clusters, outliers and cause |
| 9 Looking for Associations; 10 Using Data Displays | Two-way table, percent of row, segmented bars |
| 11 Gone In 30 Seconds | Nothing here: it uses its own data |

## The student page
Students have **Math** in their own menu, in English or Spanish, whether or not the class data is shared.

| Part | Data | Lessons |
|---|---|---|
| Unit 5 | Investments the student owns, plus the S&P 500 ETF, Nike and Apple. "Mine" is their real account as a line: slope is shares, y-intercept is everything else | 1 to 10 |
| Unit 6, Market days | Each point is a day: how much the S&P 500 changed and how much one investment changed. Public prices, so it always works | 1 to 10 |
| Unit 6, My class | The class as lettered points, with the student's own point marked. Off until the teacher shares it in the class settings, and only with 5 or more students who traded | 1 to 10 |

- **Same letters as the board**, so "look at point F" works, as long as no one has just made a first trade. The class data can be 15 seconds old, and a student's copy holds still once it opens.
- **No returns in the class data.** With the ranks on, a return could be matched to a nickname. The teacher's board still has returns.
- Explanations of slope and y-intercept wait behind "Check your thinking". Nothing students do on the page is saved or graded.

## Not built yet
- Letting students set their own cutoffs for the two-way table.
- Collecting students' answers. The questions are for talking or for paper.

## The math
`lib/math-lab.ts` holds it, with hand-worked tests in `tests/math-lab.test.ts`. The computer's line is least squares. "No clear linear association"
means r is between -0.3 and 0.3, a rule of thumb for discussion. `npm run check-analytics` rebuilds the numbers on the analysis pages from raw orders.
