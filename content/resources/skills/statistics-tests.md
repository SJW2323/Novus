---
slug: statistics-tests
board: ALL
category: maths
title: Statistical tests: choosing and interpreting
free: false
order: 3
summary: Null hypotheses, chi-squared, Student's t-test, correlation coefficients, p = 0.05 and degrees of freedom.
---
## The null hypothesis
Every test starts with a **null hypothesis**: there is **no significant difference** (or no significant correlation, or no association) and any difference is due to chance.

## Choosing the test
| Your data | Test |
| --- | --- |
| Frequencies in categories, compared with expected values (for example, genetic cross ratios) | **Chi-squared (χ²)** |
| Comparing the means of **two** sets of continuous data | **Student's t-test** |
| Is there a **correlation** between two variables measured on the same individuals? | **Correlation coefficient** (for example, Spearman's rank) |

## Interpreting the result
1. Calculate the test statistic.
2. Work out the **degrees of freedom**: χ² = number of categories − 1; unpaired t-test = (n₁ + n₂) − 2.
3. Find the **critical value** at **p = 0.05** (5% probability that the result is due to chance).
4. Compare:
   - If your value is **greater than or equal to** the critical value, **reject** the null hypothesis: the difference is significant; there is less than a 5% probability it is due to chance.
   - If it is **less than** the critical value, **accept** the null hypothesis: the difference is not significant.

## Chi-squared formula
χ² = Σ (O − E)² ÷ E, where O is observed and E is expected frequency. Use raw counts, never percentages.

## Wording that earns marks
"The calculated value (5.6) is greater than the critical value (3.84) at p = 0.05 with 1 degree of freedom, so we reject the null hypothesis. There is a significant difference between the observed and expected results; the probability that the difference is due to chance is less than 5%."

## Check yourself
Q: Which test would you use to compare the mean leaf length in sun and shade?
A: Student's t-test, because you are comparing two means of continuous data.
Q: In a dihybrid cross with four phenotype classes, how many degrees of freedom are there for chi-squared?
A: 3 (four categories minus one).
Q: Your calculated χ² is 2.1 and the critical value is 7.82. What do you conclude?
A: Accept the null hypothesis; there is no significant difference between observed and expected, and the difference is due to chance.
