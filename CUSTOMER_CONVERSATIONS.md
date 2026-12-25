# Customer Conversations — LLM Cost Optimizer

**Interview status:** 3 of 3 interviews completed  
**Interview period:** December 26, 2026  
**Research method:** Short, semi-structured text interviews  
**Important consent note:** All three participants answered the interview questions. However, the chats provided here do not explicitly confirm permission to publish participants' names and identifiable direct quotes in the assignment. Confirm that permission with each participant before submitting this document with their names. If permission is not granted, replace names with anonymized labels (Participant 1, Participant 2, Participant 3).

## Interview objectives

The interviews were conducted to understand how developers use paid LLM APIs, how they monitor API spending, how they choose models, and which cost-optimization capabilities would be useful.

## Interview questions

The interviews used questions from this list, with follow-ups where needed:

1. Could you briefly introduce yourself and describe your current role and projects?
2. Do you use AI APIs such as OpenAI, Gemini, or Anthropic?
3. Do you use your own paid API keys and pay for API usage yourself?
4. How often do you use these APIs, and what do you mainly use them for?
5. Approximately how much do you spend on the APIs per month?
6. Do you face difficulties managing API costs, tracking usage, or choosing a suitable model?
7. How do you currently track API usage and manage spending?
8. Have you tried cheaper models or other providers? How was the experience?
9. Would a tool that compares models, estimates costs, and recommends suitable options be useful? Why?
10. What feature would you most like to see in an LLM cost-optimization tool?

---

## Interview 1: Abhijeet Sharma

**Role:** Data Analyst at Algions Labs Private Limited  
**Education:** B.Tech in Computer Science, Lovely Professional University  
**Date:** December 26, 2026  
**Duration:** Approximately 15 minutes  
**Method:** WhatsApp text interview  
**API provider:** OpenAI API  
**Monthly API spend:** Approximately ₹850–₹1,700 (paid personally)  
**Consent:** Interview completed. Permission to include the participant's name and identifiable quotes in the submitted document still needs confirmation.

### Summary

Abhijeet uses the OpenAI API in his Medicare Disease Risk Analyser project and for coding, project testing, task automation, and experimenting with AI features. He pays for API usage through his personal OpenAI account. His main difficulty is keeping track of usage and avoiding unexpected charges. He regularly checks the OpenAI usage dashboard and sets spending limits to manage costs.

He has also tried cheaper models and other providers. Although these options can reduce costs, he sometimes finds their response quality lower. He believes a comparison tool that estimates costs and recommends suitable models would help him make better choices. His preferred capability is automatic model switching based on cost and response quality.

### Direct quotes

1. "it can be difficult to track usage and avoid unexpected charges."
2. "they help save money, but sometimes the response quality isn't as good."
3. "automatic model switching based on cost and response quality to get the best results at the lowest price."

### Surprising finding

Cost reduction alone is not enough; the participant also wants to maintain response quality.

### Product change suggested

Add model comparison and cost estimation, spending visibility and limits, and a quality-aware model-routing or automatic-switching option.

---

## Interview 2: Harsh Jaiswal

**Role:** Full Stack Developer (freelance)  
**Date:** December 26, 2026  
**Duration:** Approximately 12 minutes  
**Method:** WhatsApp text interview  
**API provider:** Gemini API through Firebase GenAI  
**Monthly API spend:** Approximately ₹1,000–₹2,000 (paid API key)  
**Consent:** Interview completed. Permission to include the participant's name and identifiable quotes in the submitted document still needs confirmation.

### Summary

Harsh mainly works on freelance web and app development projects. He uses a paid Gemini API key across many of his projects, including an AI food-item description generator and a food-item image generator. He estimates that he spends around ₹1,000–₹2,000 per month.

He does not report difficulty tracking usage because Firebase GenAI provides a dashboard that makes usage easy to monitor. However, comparing the costs of different AI models is still something he has to do manually. He has not tried other providers because he considers Gemini the cheapest option for his needs. He said that a tool for comparing model costs and testing options together would save time and effort.

### Direct quotes

1. "I have to do manually"
2. "Yess it is easy to track aa it provides proper dashboard for the usases"
3. "Yess highly because I will save my time effort i can directly test all at once"

### Surprising finding

Usage tracking is already straightforward for him, but model-cost comparison remains manual. This suggests that a separate usage dashboard is not equally important to every API user.

### Product change suggested

Provide side-by-side model cost comparisons and a way to test multiple models from one place. Keep usage tracking as a useful capability, but do not assume that every user needs a separate dashboard.

---

## Interview 3: Rishabh Srivastava

**Role:** Web Development Intern and freelancer  
**Date:** December 26, 2026  
**Method:** Text interview  
**API providers:** OpenAI and Gemini (has used both free and paid plans; sometimes pays for usage with his own API keys)  
**Monthly API spend:** Approximately ₹800–₹1,200  
**Consent:** Interview completed. Permission to include the participant's name and identifiable quotes in the submitted document still needs confirmation.

### Summary

Rishabh builds websites and works on both frontend and backend development. He uses OpenAI and Gemini APIs a few times a week, mainly to add AI features, test API integrations, and experiment with different models. His monthly spend varies with project and testing activity, and he estimates it at around ₹800–₹1,200.

He sometimes finds it difficult to track API costs and decide which model is suitable without spending too much. He checks OpenAI or Gemini dashboards himself and uses no separate tracking tool. He has tried cheaper models and finds them suitable for basic tasks, but their response quality is sometimes lower than that of more expensive models. He wants to compare cost and quality before choosing a model.

### Direct quotes

1. "I find it difficult to track API costs and choose which model is best without spending too much money."
2. "I don't use any special tool for tracking it."
3. "They are good for basic tasks, but sometimes the response quality is not as good as the expensive models."
4. "I would like a feature that shows how much money I'm spending on APIs in real time."

### Surprising finding

The participant balances price against response quality, rather than choosing a model based on price alone.

### Product change suggested

Add real-time API spend tracking and model comparisons that help users evaluate both cost and response quality.

---

## Cross-interview findings

### Common needs

- Developers want to understand and control their LLM API spending.
- Comparing models and estimating costs can require manual effort.
- Choosing the cheapest model is not always sufficient; response quality also matters.
- Participants showed interest in a tool that makes model comparison and cost decisions easier.

### Differences observed

- Abhijeet already monitors usage and sets spending limits, but wants quality-aware automatic model switching.
- Harsh finds Firebase GenAI's usage dashboard sufficient for tracking, but still compares model costs manually.
- Rishabh checks provider dashboards manually and specifically wants real-time spending visibility.

### Product implications

1. **Model comparison:** Show model prices and estimated costs side by side.
2. **Cost and quality trade-offs:** Help users compare affordability with expected response quality instead of recommending only the cheapest model.
3. **Usage monitoring:** Provide a consolidated view of API spending, with real-time or frequently refreshed usage where provider data supports it.
4. **Model routing:** Explore automatic model selection or switching based on user-defined cost and quality preferences.

### Research limitation

These three interviews are a small qualitative sample, not a representative survey. Findings should be treated as early user signals and validated with more developers before making broad claims.
