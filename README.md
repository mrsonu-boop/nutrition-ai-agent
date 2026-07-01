# 🥗 NutriGenie — AI-Powered Nutrition Agent

> **Powered by IBM Watsonx.ai + Granite models** | Python Flask | Bootstrap 5 | Dark Mode | Indian Food Expertise

A fully-featured, production-ready AI nutrition web application that delivers personalized meal plans, calorie analysis, BMI calculations, and family diet recommendations — all powered by IBM's Granite LLM via Watsonx.ai.

---

## ✨ Features

| Feature | Description |
|---------|-------------|
| 🤖 **AI Chat** | Real-time chat with NutriGenie powered by IBM Watsonx.ai Granite |
| 📊 **Nutrition Dashboard** | BMI calculator, daily calorie calculator, macro breakdown |
| 📅 **Meal Planner** | 3/5/7-day Indian-focused meal plan generator |
| 👨‍👩‍👧 **Family Profiles** | Multi-member nutrition management with personalized plans |
| 🌗 **Dark Mode** | Full dark/light theme with persistent preference |
| 📱 **Mobile Responsive** | Works perfectly on all screen sizes |
| 🇮🇳 **Indian Food DB** | Deep knowledge of Indian cuisine, regional foods, superfoods |
| ⚙️ **Agent Instructions** | Easily customize agent behavior in one `AGENT_INSTRUCTIONS` block |
| 💾 **Local Storage** | Chat history & profiles persist across sessions |

---

## 📁 Project Structure

```
nutrition-agent/
├── app.py                  ← Flask backend + Watsonx.ai + Agent Instructions
├── .env.example            ← Environment variable template
├── .env                    ← Your credentials (DO NOT COMMIT)
├── requirements.txt        ← Python dependencies
├── templates/
│   └── index.html          ← Full frontend HTML (single page)
├── static/
│   ├── style.css           ← All styles, dark mode, animations
│   └── app.js              ← Full interactive JavaScript
└── README.md               ← This file
```

---

## 🚀 Quick Start

### Step 1 — Clone / Download

```bash
cd nutrition-agent
```

### Step 2 — Create Virtual Environment

```bash
# Windows
python -m venv venv
venv\Scripts\activate

# macOS / Linux
python3 -m venv venv
source venv/bin/activate
```

### Step 3 — Install Dependencies

```bash
pip install -r requirements.txt
```

### Step 4 — Configure Environment Variables

```bash
# Copy the example file
cp .env.example .env
```

Open `.env` and fill in:

```env
IBM_API_KEY=your_ibm_cloud_api_key_here
WATSONX_PROJECT_ID=your_watsonx_project_id_here
WATSONX_URL=https://us-south.ml.cloud.ibm.com
FLASK_SECRET_KEY=any-random-32-character-string
WATSONX_MODEL_ID=ibm/granite-3-3-8b-instruct
```

### Step 5 — Run the Application

```bash
python app.py
```

Open your browser at **http://localhost:5000** 🎉

---

## 🔑 Getting IBM Cloud Credentials

### IBM API Key
1. Go to [IBM Cloud Console](https://cloud.ibm.com/)
2. Click your profile → **Manage** → **Access (IAM)**
3. Go to **API keys** → **Create an IBM Cloud API key**
4. Copy the key immediately (only shown once)

### Watsonx.ai Project ID
1. Go to [IBM Watsonx.ai](https://dataplatform.cloud.ibm.com/wx/home)
2. Create a new project (or use existing)
3. Go to **Manage** tab → **General**
4. Copy the **Project ID** shown there

### Supported Granite Models
| Model ID | Description |
|----------|-------------|
| `ibm/granite-3-3-8b-instruct` | Latest, fast, recommended ⭐ |
| `ibm/granite-3-2-8b-instruct` | Previous generation |
| `ibm/granite-13b-chat-v2` | Larger, more capable |

---

## ⚙️ Customizing Agent Behavior

All agent customization is in the `AGENT_INSTRUCTIONS` dictionary in `app.py`:

```python
AGENT_INSTRUCTIONS = {

    # Change the agent's personality and tone
    "persona": "You are NutriGenie, a warm nutrition coach...",

    # Add/remove diet specializations
    "specializations": [
        "Indian vegetarian and vegan diets",
        "Diabetic-friendly meal planning",
        # Add more here...
    ],

    # Indian food knowledge depth
    "indian_food_focus": "...",

    # Safety rules (IMPORTANT - do not remove critical ones)
    "safety_rules": "...",

    # How responses are formatted
    "response_style": "...",

    # Calorie calculation guidelines
    "calorie_guidelines": "...",

    # Family nutrition advice approach
    "family_focus": "...",
}
```

### Example Customizations

**Make it more formal:**
```python
"persona": "You are Dr. NutriGenie, a clinical nutrition expert who provides evidence-based dietary guidance with precise medical terminology."
```

**Add keto specialization:**
```python
"specializations": [
    ...existing items...,
    "Ketogenic diet and low-carb Indian adaptations",
    "Carnivore diet guidance",
],
```

**Change language:**
```python
"persona": "... Always respond in Hindi when the user writes in Hindi.",
```

---

## 🌐 API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/chat` | Main AI chat with Granite model |
| `POST` | `/api/bmi` | BMI calculation |
| `POST` | `/api/calories` | Daily calorie needs (Harris-Benedict) |
| `POST` | `/api/meal-plan` | Generate weekly meal plan |
| `GET`  | `/api/quick-tips` | Random daily nutrition tips |
| `GET`  | `/api/health` | Health check for deployment |

### Chat API Example
```bash
curl -X POST http://localhost:5000/api/chat \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Give me a weight loss meal plan",
    "history": [],
    "profile": {"name": "Priya", "diet_type": "vegetarian", "goal": "lose_weight"}
  }'
```

---

## 🐳 Docker Deployment

### Dockerfile
```dockerfile
FROM python:3.11-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 5000
CMD ["gunicorn", "-w", "2", "-b", "0.0.0.0:5000", "app:app"]
```

### Build & Run
```bash
docker build -t nutrigenie .
docker run -p 5000:5000 --env-file .env nutrigenie
```

---

## ☁️ Cloud Deployment

### IBM Cloud Code Engine

```bash
# Install IBM Cloud CLI + Code Engine plugin
ibmcloud login
ibmcloud ce project create --name nutrigenie-project
ibmcloud ce project select --name nutrigenie-project

# Deploy from local source
ibmcloud ce app create \
  --name nutrigenie \
  --src . \
  --build-strategy buildpacks \
  --env IBM_API_KEY=your_key \
  --env WATSONX_PROJECT_ID=your_id \
  --env FLASK_SECRET_KEY=your_secret \
  --port 5000
```

### Render / Railway / Heroku

1. Push to GitHub
2. Connect to your deployment platform
3. Add environment variables from `.env` in the platform dashboard
4. Set start command: `gunicorn -w 2 -b 0.0.0.0:$PORT app:app`

---

## 🔒 Security Notes

- ✅ Never commit `.env` to version control — add it to `.gitignore`
- ✅ Use environment variables for all credentials
- ✅ The `FLASK_SECRET_KEY` should be a random 32+ character string
- ✅ Set `FLASK_DEBUG=False` in production
- ✅ Consider adding rate limiting for the `/api/chat` endpoint in production

---

## 🧪 Testing

```bash
# Test health endpoint
curl http://localhost:5000/api/health

# Test BMI
curl -X POST http://localhost:5000/api/bmi \
  -H "Content-Type: application/json" \
  -d '{"weight": 70, "height": 170}'

# Test calorie calculator
curl -X POST http://localhost:5000/api/calories \
  -H "Content-Type: application/json" \
  -d '{"weight": 70, "height": 170, "age": 30, "gender": "female", "activity": "moderate", "goal": "maintain"}'
```

---

## 📦 Requirements

| Package | Version | Purpose |
|---------|---------|---------|
| flask | 3.0.3 | Web framework |
| flask-cors | 4.0.1 | Cross-origin support |
| python-dotenv | 1.0.1 | Environment variable loading |
| ibm-watsonx-ai | 1.1.2 | IBM Watsonx.ai SDK |
| requests | 2.32.3 | HTTP client |
| gunicorn | 22.0.0 | Production WSGI server |

---

## 🐛 Troubleshooting

| Error | Fix |
|-------|-----|
| `IBM_API_KEY and WATSONX_PROJECT_ID must be set` | Copy `.env.example` to `.env` and add your credentials |
| `Failed to get response from AI` | Check your IBM API key is valid and has Watsonx.ai access |
| `ibm_watsonx_ai not found` | Run `pip install ibm-watsonx-ai==1.1.2` |
| Chat returns empty response | The model may be busy; try a different `WATSONX_MODEL_ID` |
| Templates not found | Make sure you run `python app.py` from the `nutrition-agent/` folder |

---

## 📝 License

MIT License — free to use, modify, and distribute.

---

<div align="center">

**🥗 NutriGenie AI** · Powered by **IBM Watsonx.ai + Granite** · Built with ❤️ for healthy living

</div>
