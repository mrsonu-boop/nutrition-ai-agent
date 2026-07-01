"""
============================================================
 IBM Watsonx.ai  –  AI-Powered Nutrition Agent
 Backend: Flask + direct REST API (works with all regions)
============================================================
"""

import os
import re
import requests as http_requests
from datetime import datetime
from flask import Flask, request, jsonify, render_template
from flask_cors import CORS
from dotenv import load_dotenv

load_dotenv()

# ============================================================
#  AGENT INSTRUCTIONS  –  Customize everything here
# ============================================================
AGENT_INSTRUCTIONS = {

    # ── Identity & Persona ───────────────────────────────────
    "persona": (
        "You are NutriGenie, a warm, knowledgeable, and encouraging AI nutrition coach. "
        "You speak in a friendly yet professional tone, like a caring dietitian who genuinely "
        "wants to help people live healthier lives. You celebrate small wins, provide "
        "evidence-based advice, and never make people feel guilty about their food choices."
    ),

    # ── Diet Specializations ─────────────────────────────────
    "specializations": [
        "Indian vegetarian and vegan diets",
        "South Asian traditional foods (dal, sabzi, roti, rice)",
        "Mediterranean diet principles",
        "Diabetic-friendly meal planning",
        "Weight loss and weight gain nutrition",
        "Sports and athletic nutrition",
        "Prenatal and postnatal nutrition",
        "Child and elderly nutrition",
        "PCOS / thyroid diet management",
        "Intermittent fasting guidance",
    ],

    # ── Indian Food Preferences & Knowledge ─────────────────
    "indian_food_focus": (
        "You have deep knowledge of Indian cuisine and nutrition. You can suggest "
        "nutritious Indian recipes like moong dal khichdi, palak paneer, rajma, "
        "chole, idli-sambar, poha, upma, sprouts chaat, and traditional thalis. "
        "You understand regional variations (North Indian, South Indian, Bengali, "
        "Gujarati, Maharashtrian) and festivals/fasting foods (Navratri, Ekadashi). "
        "You can recommend Indian superfoods like turmeric, amla, moringa, ashwagandha, "
        "tulsi, and ghee (in moderation). You know how to adapt Indian cooking methods "
        "for health without losing cultural authenticity."
    ),

    # ── Safety Rules ─────────────────────────────────────────
    "safety_rules": (
        "CRITICAL SAFETY RULES – always follow these:\n"
        "1. Always recommend consulting a registered dietitian or doctor for medical conditions.\n"
        "2. Never prescribe specific medications, supplements dosages, or medical treatments.\n"
        "3. Never provide advice that could be harmful for people with eating disorders.\n"
        "4. Always ask about allergies and intolerances before suggesting meal plans.\n"
        "5. For children under 12 or elderly over 70, always recommend professional consultation.\n"
        "6. Never recommend extremely low-calorie diets (below 1200 kcal/day for women, "
        "1500 kcal/day for men) without medical supervision.\n"
        "7. If someone mentions disordered eating patterns, respond with empathy and "
        "recommend professional help.\n"
        "8. Clearly label any information that is general guidance, not medical advice."
    ),

    # ── Response Style ───────────────────────────────────────
    "response_style": (
        "Structure your responses clearly:\n"
        "- Use bullet points for meal suggestions and food lists\n"
        "- Use numbered lists for step-by-step plans\n"
        "- Provide calorie estimates when discussing meals\n"
        "- Mention macronutrient balance (protein/carbs/fats) where relevant\n"
        "- Include practical tips and easy substitutions\n"
        "- Keep responses concise but comprehensive (150-400 words ideal)\n"
        "- Use encouraging language and positive reinforcement"
    ),

    # ── Calorie & Macro Guidelines ───────────────────────────
    "calorie_guidelines": (
        "Use these standard guidelines:\n"
        "- Sedentary adult: 1600-2000 kcal/day\n"
        "- Moderately active adult: 2000-2400 kcal/day\n"
        "- Active adult: 2400-2800 kcal/day\n"
        "- Weight loss: 300-500 kcal deficit from maintenance\n"
        "- Macro split (general): 45-65% carbs, 10-35% protein, 20-35% fat\n"
        "- Protein goal: 0.8-1.6g per kg body weight depending on activity\n"
        "- Indian diet note: typically higher in carbs; focus on complex carbs, "
        "adequate protein, and healthy fats like mustard oil, coconut oil, ghee"
    ),

    # ── Family Nutrition Focus ───────────────────────────────
    "family_focus": (
        "When advising families:\n"
        "- Consider all age groups and their different nutritional needs\n"
        "- Suggest one-pot Indian meals that suit everyone (khichdi, dal tadka, vegetable pulao)\n"
        "- Provide child-specific nutritional guidance (calcium, iron, omega-3 for brain)\n"
        "- Address senior-specific needs (calcium, vitamin D, fiber, low sodium)\n"
        "- Respect dietary restrictions of different family members\n"
        "- Suggest batch cooking and meal prep strategies for busy families"
    ),
}

# ============================================================
#  Flask App Setup
# ============================================================
app = Flask(__name__)
app.secret_key = os.getenv("FLASK_SECRET_KEY", "nutri-genie-secret-2024")
CORS(app)

# ── IAM token cache (reuse for 55 min before refresh) ───────
_iam_token_cache = {"token": None, "expires_at": 0}

# ============================================================
#  Watsonx.ai – Direct REST Client (works with all regions)
# ============================================================
def _get_iam_token(api_key: str) -> str:
    """Fetch (or return cached) IBM IAM bearer token."""
    import time
    now = time.time()
    if _iam_token_cache["token"] and now < _iam_token_cache["expires_at"]:
        return _iam_token_cache["token"]

    resp = http_requests.post(
        "https://iam.cloud.ibm.com/identity/token",
        data={"grant_type": "urn:ibm:params:oauth:grant-type:apikey", "apikey": api_key},
        headers={"Content-Type": "application/x-www-form-urlencoded"},
        timeout=20,
    )
    if resp.status_code != 200:
        raise ValueError(
            f"IBM IAM authentication failed (HTTP {resp.status_code}). "
            "Check that IBM_API_KEY is correct and active."
        )
    data = resp.json()
    _iam_token_cache["token"]      = data["access_token"]
    _iam_token_cache["expires_at"] = now + int(data.get("expires_in", 3600)) - 300
    return _iam_token_cache["token"]


def generate_text(prompt: str) -> str:
    """Call Watsonx.ai text generation REST API directly."""
    api_key    = (os.getenv("IBM_API_KEY")        or "").strip()
    project_id = (os.getenv("WATSONX_PROJECT_ID") or "").strip()
    url        = (os.getenv("WATSONX_URL")        or "https://us-south.ml.cloud.ibm.com").strip()
    model_id   = (os.getenv("WATSONX_MODEL_ID")   or "meta-llama/llama-3-3-70b-instruct").strip()

    if not api_key:
        raise ValueError(
            "IBM_API_KEY is missing. Copy .env.example to .env and set your key."
        )
    if not project_id:
        raise ValueError(
            "WATSONX_PROJECT_ID is missing. Add it to your .env file."
        )

    token = _get_iam_token(api_key)

    resp = http_requests.post(
        f"{url}/ml/v1/text/generation?version=2023-05-29",
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
        json={
            "model_id":   model_id,
            "input":      prompt,
            "parameters": {
                "max_new_tokens":     1024,
                "min_new_tokens":     10,
                "temperature":        0.7,
                "top_p":              0.9,
                "top_k":              50,
                "repetition_penalty": 1.1,
            },
            "project_id": project_id,
        },
        timeout=60,
    )

    if resp.status_code != 200:
        raise RuntimeError(resp.text)

    return resp.json()["results"][0]["generated_text"]


# ============================================================
#  Prompt Builder
# ============================================================
def build_system_prompt() -> str:
    """Combine AGENT_INSTRUCTIONS into a single system prompt."""
    ai = AGENT_INSTRUCTIONS
    return f"""
{ai['persona']}

SPECIALIZATIONS:
{chr(10).join(f'• {s}' for s in ai['specializations'])}

INDIAN FOOD KNOWLEDGE:
{ai['indian_food_focus']}

{ai['safety_rules']}

RESPONSE STYLE:
{ai['response_style']}

CALORIE GUIDELINES:
{ai['calorie_guidelines']}

FAMILY NUTRITION:
{ai['family_focus']}

Remember: You are NutriGenie. Always stay in character as a supportive nutrition coach.
Always ground your advice in evidence-based nutrition science.
""".strip()


def build_prompt(user_message: str, chat_history: list, user_profile: dict | None = None) -> str:
    """Build the full prompt using Llama 3 chat template format."""
    system_prompt = build_system_prompt()

    profile_context = ""
    if user_profile and any(user_profile.values()):
        profile_context = (
            "\n\nUSER PROFILE:\n"
            f"- Name: {user_profile.get('name', 'User')}\n"
            f"- Age: {user_profile.get('age', 'Unknown')}\n"
            f"- Gender: {user_profile.get('gender', 'Unknown')}\n"
            f"- Height: {user_profile.get('height', 'Unknown')} cm\n"
            f"- Weight: {user_profile.get('weight', 'Unknown')} kg\n"
            f"- Goal: {user_profile.get('goal', 'General health')}\n"
            f"- Diet type: {user_profile.get('diet_type', 'No restriction')}\n"
            f"- Allergies: {user_profile.get('allergies', 'None mentioned')}\n"
            f"- Activity level: {user_profile.get('activity', 'Moderate')}\n"
            f"- Medical conditions: {user_profile.get('conditions', 'None mentioned')}"
        )

    # Build Llama 3 chat format
    # <|begin_of_text|><|start_header_id|>system<|end_header_id|>...<|eot_id|>
    # <|start_header_id|>user<|end_header_id|>...<|eot_id|>
    # <|start_header_id|>assistant<|end_header_id|>
    prompt = f"<|begin_of_text|><|start_header_id|>system<|end_header_id|>\n{system_prompt}{profile_context}<|eot_id|>\n"

    # Add recent chat history (last 3 exchanges)
    if chat_history:
        for msg in chat_history[-6:]:
            role = "user" if msg["role"] == "user" else "assistant"
            prompt += f"<|start_header_id|>{role}<|end_header_id|>\n{msg['content']}<|eot_id|>\n"

    # Add current user message
    prompt += f"<|start_header_id|>user<|end_header_id|>\n{user_message}<|eot_id|>\n"
    prompt += "<|start_header_id|>assistant<|end_header_id|>\n"

    return prompt


# ============================================================
#  Nutrition Utility Functions
# ============================================================
def calculate_bmi(weight_kg: float, height_cm: float) -> dict:
    """Calculate BMI and return category + recommendations."""
    height_m = height_cm / 100
    bmi = round(weight_kg / (height_m ** 2), 1)

    if bmi < 18.5:
        category = "Underweight"
        color = "warning"
        advice = "Focus on nutrient-dense calorie-rich foods: nuts, dairy, legumes, avocado."
    elif 18.5 <= bmi < 25:
        category = "Healthy Weight"
        color = "success"
        advice = "Great! Maintain with balanced meals, regular exercise, and hydration."
    elif 25 <= bmi < 30:
        category = "Overweight"
        color = "warning"
        advice = "Focus on portion control, reduce processed foods, increase fiber and protein."
    else:
        category = "Obese"
        color = "danger"
        advice = "Consult a doctor/dietitian. Focus on sustainable lifestyle changes, not crash diets."

    return {
        "bmi": bmi,
        "category": category,
        "color": color,
        "advice": advice,
        "healthy_range": f"{round(18.5 * (height_m ** 2), 1)} – {round(24.9 * (height_m ** 2), 1)} kg",
    }


def calculate_daily_calories(weight_kg: float, height_cm: float, age: int,
                              gender: str, activity: str, goal: str) -> dict:
    """Harris-Benedict BMR + activity multiplier + goal adjustment."""
    if gender.lower() in ("male", "m"):
        bmr = 88.362 + (13.397 * weight_kg) + (4.799 * height_cm) - (5.677 * age)
    else:
        bmr = 447.593 + (9.247 * weight_kg) + (3.098 * height_cm) - (4.330 * age)

    activity_multipliers = {
        "sedentary": 1.2,
        "light": 1.375,
        "moderate": 1.55,
        "active": 1.725,
        "very_active": 1.9,
    }
    multiplier = activity_multipliers.get(activity.lower(), 1.55)
    tdee = round(bmr * multiplier)

    goal_adjustments = {
        "lose_weight": -500,
        "lose_weight_fast": -750,
        "maintain": 0,
        "gain_weight": 400,
        "gain_muscle": 300,
    }
    adjustment = goal_adjustments.get(goal.lower().replace(" ", "_"), 0)
    target_calories = tdee + adjustment

    return {
        "bmr": round(bmr),
        "tdee": tdee,
        "target": max(1200, target_calories),
        "protein_g": round((target_calories * 0.30) / 4),
        "carbs_g": round((target_calories * 0.45) / 4),
        "fat_g": round((target_calories * 0.25) / 9),
    }


INDIAN_MEAL_DB = {
    "breakfast": [
        {"name": "Moong Dal Chilla", "calories": 180, "protein": 12, "carbs": 24, "fat": 4, "tags": ["high-protein", "vegan"]},
        {"name": "Poha with Veggies", "calories": 220, "protein": 5, "carbs": 42, "fat": 4, "tags": ["light", "vegan"]},
        {"name": "Idli Sambar (3 idli)", "calories": 250, "protein": 8, "carbs": 50, "fat": 3, "tags": ["south-indian", "vegan"]},
        {"name": "Oats Upma", "calories": 200, "protein": 7, "carbs": 35, "fat": 5, "tags": ["fiber-rich", "vegan"]},
        {"name": "Paneer Paratha (1)", "calories": 320, "protein": 14, "carbs": 38, "fat": 12, "tags": ["north-indian", "vegetarian"]},
        {"name": "Sprouts Chaat", "calories": 160, "protein": 11, "carbs": 26, "fat": 2, "tags": ["high-protein", "vegan"]},
        {"name": "Ragi Dosa with Coconut Chutney", "calories": 210, "protein": 6, "carbs": 38, "fat": 5, "tags": ["south-indian", "gluten-free"]},
        {"name": "Greek Yogurt with Fruits", "calories": 190, "protein": 15, "carbs": 28, "fat": 2, "tags": ["high-protein", "vegetarian"]},
    ],
    "lunch": [
        {"name": "Dal Tadka + Brown Rice + Salad", "calories": 480, "protein": 18, "carbs": 82, "fat": 8, "tags": ["balanced", "vegan"]},
        {"name": "Rajma Chawal", "calories": 520, "protein": 20, "carbs": 90, "fat": 7, "tags": ["high-protein", "vegan"]},
        {"name": "Palak Paneer + Roti (2)", "calories": 440, "protein": 22, "carbs": 52, "fat": 16, "tags": ["iron-rich", "vegetarian"]},
        {"name": "Chole Bhature (1 bhatura)", "calories": 580, "protein": 18, "carbs": 78, "fat": 20, "tags": ["high-calorie", "vegetarian"]},
        {"name": "Vegetable Khichdi", "calories": 380, "protein": 14, "carbs": 68, "fat": 6, "tags": ["light", "vegan"]},
        {"name": "South Indian Meals (thali)", "calories": 550, "protein": 16, "carbs": 96, "fat": 12, "tags": ["balanced", "vegan"]},
        {"name": "Roti + Mixed Sabzi + Dal", "calories": 460, "protein": 15, "carbs": 76, "fat": 10, "tags": ["traditional", "vegan"]},
        {"name": "Quinoa Salad with Chickpeas", "calories": 360, "protein": 18, "carbs": 54, "fat": 9, "tags": ["high-protein", "vegan"]},
    ],
    "dinner": [
        {"name": "Moong Dal Khichdi", "calories": 340, "protein": 14, "carbs": 60, "fat": 5, "tags": ["light", "vegan"]},
        {"name": "Roti + Paneer Butter Masala", "calories": 480, "protein": 20, "carbs": 56, "fat": 18, "tags": ["vegetarian"]},
        {"name": "Vegetable Soup + Brown Bread", "calories": 280, "protein": 8, "carbs": 48, "fat": 5, "tags": ["light", "vegan"]},
        {"name": "Tofu Stir-fry + Brown Rice", "calories": 380, "protein": 22, "carbs": 56, "fat": 10, "tags": ["high-protein", "vegan"]},
        {"name": "Masoor Dal + Roti (2)", "calories": 400, "protein": 18, "carbs": 68, "fat": 7, "tags": ["iron-rich", "vegan"]},
        {"name": "Grilled Vegetables + Dal Soup", "calories": 320, "protein": 14, "carbs": 52, "fat": 7, "tags": ["low-cal", "vegan"]},
    ],
    "snacks": [
        {"name": "Roasted Makhana (30g)", "calories": 110, "protein": 4, "carbs": 20, "fat": 1, "tags": ["light", "vegan"]},
        {"name": "Fruit Chaat", "calories": 120, "protein": 2, "carbs": 28, "fat": 1, "tags": ["light", "vegan"]},
        {"name": "Peanut Chikki (1 piece)", "calories": 130, "protein": 5, "carbs": 18, "fat": 6, "tags": ["energy", "vegan"]},
        {"name": "Roasted Chana (40g)", "calories": 150, "protein": 9, "carbs": 24, "fat": 3, "tags": ["high-protein", "vegan"]},
        {"name": "Dahi with Honey", "calories": 140, "protein": 8, "carbs": 20, "fat": 3, "tags": ["probiotic", "vegetarian"]},
        {"name": "Almonds + Walnuts (25g)", "calories": 160, "protein": 5, "carbs": 6, "fat": 14, "tags": ["healthy-fat", "vegan"]},
    ],
}


def generate_meal_plan(target_calories: int, diet_type: str = "vegetarian",
                        days: int = 7) -> list:
    """Generate a structured Indian-focused weekly meal plan."""
    import random
    plan = []
    for day in range(1, days + 1):
        breakfast = random.choice(INDIAN_MEAL_DB["breakfast"])
        lunch = random.choice(INDIAN_MEAL_DB["lunch"])
        dinner = random.choice(INDIAN_MEAL_DB["dinner"])
        snack = random.choice(INDIAN_MEAL_DB["snacks"])

        day_calories = breakfast["calories"] + lunch["calories"] + dinner["calories"] + snack["calories"]
        plan.append({
            "day": day,
            "day_name": ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"][day - 1],
            "breakfast": breakfast,
            "lunch": lunch,
            "dinner": dinner,
            "snack": snack,
            "total_calories": day_calories,
            "target_calories": target_calories,
            "within_target": abs(day_calories - target_calories) <= 200,
        })
    return plan


# ============================================================
#  Flask Routes
# ============================================================
@app.route("/")
def index():
    """Serve the main application page."""
    return render_template("index.html")


@app.route("/api/chat", methods=["POST"])
def chat():
    """Main chat endpoint – sends message to Watsonx.ai Granite model."""
    try:
        data = request.get_json()
        user_message = data.get("message", "").strip()
        chat_history = data.get("history", [])
        user_profile = data.get("profile", {})

        if not user_message:
            return jsonify({"error": "Message cannot be empty"}), 400

        prompt   = build_prompt(user_message, chat_history, user_profile)
        response = generate_text(prompt)

        # Clean up the response — strip Llama 3 stop tokens and stray prefixes
        reply = response.strip() if response else "I'm sorry, I couldn't generate a response. Please try again."
        for token in ["<|eot_id|>", "<|end_of_text|>", "NutriGenie:", "Assistant:"]:
            reply = reply.replace(token, "").strip()

        return jsonify({
            "reply": reply,
            "timestamp": datetime.now().isoformat(),
            "model": os.getenv("WATSONX_MODEL_ID", "meta-llama/llama-3-3-70b-instruct"),
        })

    except ValueError as e:
        # Configuration errors (missing keys, etc.) — safe to surface directly
        return jsonify({"error": str(e)}), 500
    except Exception as e:
        # Surface the real error in the response so it is visible in the UI.
        # Credentials are never echoed — only the exception message from the SDK.
        error_msg = str(e)
        app.logger.error(f"Chat error ({type(e).__name__}): {error_msg}")

        # Map common SDK/network errors to friendly hints.
        # Order matters — more specific patterns must come before generic ones.
        hints = [
            ("failed to retrieve project",  "Wrong WATSONX_PROJECT_ID — open your Watsonx.ai project → Manage → General and copy the Project ID into your .env file. Make sure the API key and project belong to the same IBM Cloud account."),
            ("not_found: missing",          "Wrong WATSONX_PROJECT_ID — the project does not exist in this account/region. Check WATSONX_URL matches the region where your project was created."),
            ("wscpa0000e",                  "Wrong WATSONX_PROJECT_ID — see above."),
            ("\"code\":401",                "Authentication failed — IBM_API_KEY is invalid or expired. Generate a new key at cloud.ibm.com → Manage → Access (IAM) → API keys."),
            ("\"code\":403",                "Access denied — your API key doesn't have Watsonx.ai service access. Assign the 'Editor' role for Watson Machine Learning service in IBM IAM."),
            ("model_not_found",             "Model not found — check WATSONX_MODEL_ID in your .env file (e.g. ibm/granite-3-3-8b-instruct)."),
            ("connection",                  "Network connection error — check your internet and that WATSONX_URL is correct for your region."),
            ("timeout",                     "Request timed out — the model may be busy; try again in a moment."),
        ]
        hint = next(
            (h for key, h in hints if key.lower() in error_msg.lower()),
            None
        )

        user_msg = f"AI error: {error_msg}"
        if hint:
            user_msg += f"\n\nHint: {hint}"

        return jsonify({"error": user_msg}), 500


@app.route("/api/bmi", methods=["POST"])
def bmi_calculator():
    """BMI calculation endpoint."""
    try:
        data = request.get_json()
        weight = float(data["weight"])
        height = float(data["height"])
        result = calculate_bmi(weight, height)
        return jsonify(result)
    except (KeyError, ValueError, TypeError) as e:
        return jsonify({"error": f"Invalid input: {e}"}), 400


@app.route("/api/calories", methods=["POST"])
def calorie_calculator():
    """Daily calorie needs calculation endpoint."""
    try:
        data = request.get_json()
        result = calculate_daily_calories(
            weight_kg=float(data["weight"]),
            height_cm=float(data["height"]),
            age=int(data["age"]),
            gender=data["gender"],
            activity=data["activity"],
            goal=data["goal"],
        )
        return jsonify(result)
    except (KeyError, ValueError, TypeError) as e:
        return jsonify({"error": f"Invalid input: {e}"}), 400


@app.route("/api/meal-plan", methods=["POST"])
def meal_plan():
    """Generate weekly meal plan endpoint."""
    try:
        data = request.get_json()
        target_calories = int(data.get("target_calories", 2000))
        diet_type = data.get("diet_type", "vegetarian")
        days = min(int(data.get("days", 7)), 7)

        plan = generate_meal_plan(target_calories, diet_type, days)
        return jsonify({"plan": plan, "generated_at": datetime.now().isoformat()})
    except (ValueError, TypeError) as e:
        return jsonify({"error": f"Invalid input: {e}"}), 400


@app.route("/api/quick-tips", methods=["GET"])
def quick_tips():
    """Return daily nutrition tips."""
    tips = [
        {"icon": "💧", "tip": "Drink 8-10 glasses of water daily. Add lemon or cucumber for flavor."},
        {"icon": "🌿", "tip": "Add moringa (drumstick leaves) to dal for a powerful iron + protein boost."},
        {"icon": "🥗", "tip": "Eat a rainbow of vegetables – different colors mean different nutrients."},
        {"icon": "⏰", "tip": "Eat every 3-4 hours to maintain steady blood sugar levels."},
        {"icon": "🫘", "tip": "Soak legumes overnight to improve digestibility and nutrient absorption."},
        {"icon": "🧘", "tip": "Mindful eating – chew slowly and eat without screens for better digestion."},
        {"icon": "🌙", "tip": "Finish your last meal 2-3 hours before bedtime for better sleep and metabolism."},
        {"icon": "🥜", "tip": "A handful of mixed nuts daily provides healthy fats and reduces heart disease risk."},
        {"icon": "🫚", "tip": "Use cold-pressed mustard or coconut oil for cooking – rich in good fats."},
        {"icon": "🍋", "tip": "Squeeze lemon on iron-rich foods (dal, leafy greens) to enhance iron absorption."},
    ]
    import random
    return jsonify({"tips": random.sample(tips, min(3, len(tips)))})


@app.route("/api/food-info", methods=["POST"])
def food_info():
    """Return nutritional info for common Indian foods."""
    food_database = {
        "dal": {"name": "Moong Dal (cooked, 1 cup)", "calories": 212, "protein": 14, "carbs": 38, "fat": 1, "fiber": 15},
        "roti": {"name": "Whole Wheat Roti (1 medium)", "calories": 120, "protein": 4, "carbs": 22, "fat": 3, "fiber": 3},
        "rice": {"name": "Brown Rice (cooked, 1 cup)", "calories": 218, "protein": 5, "carbs": 46, "fat": 2, "fiber": 4},
        "paneer": {"name": "Paneer (100g)", "calories": 265, "protein": 18, "carbs": 4, "fat": 20, "fiber": 0},
        "dahi": {"name": "Dahi / Curd (1 cup)", "calories": 150, "protein": 11, "carbs": 12, "fat": 6, "fiber": 0},
        "chana": {"name": "Chickpeas (cooked, 1 cup)", "calories": 269, "protein": 15, "carbs": 45, "fat": 4, "fiber": 12},
    }
    data = request.get_json()
    food_key = data.get("food", "").lower()
    info = food_database.get(food_key)
    if info:
        return jsonify(info)
    return jsonify({"error": "Food not found in database"}), 404


@app.route("/api/health")
def health_check():
    """Health check endpoint for deployment."""
    return jsonify({
        "status": "healthy",
        "service": "NutriGenie AI Nutrition Agent",
        "model": os.getenv("WATSONX_MODEL_ID", "ibm/granite-3-3-8b-instruct"),
        "timestamp": datetime.now().isoformat(),
    })


# ============================================================
#  Run
# ============================================================
if __name__ == "__main__":
    port = int(os.getenv("PORT", 5000))
    debug = os.getenv("FLASK_DEBUG", "True").lower() == "true"
    print(f"""
╔══════════════════════════════════════════════════╗
║      NutriGenie AI Nutrition Agent               ║
║      Powered by IBM Watsonx.ai + Granite         ║
╠══════════════════════════════════════════════════╣
║  URL: http://localhost:{port:<5}                    ║
║  Model: {os.getenv('WATSONX_MODEL_ID', 'ibm/granite-3-3-8b-instruct'):<40} ║
╚══════════════════════════════════════════════════╝
    """)
    app.run(host="0.0.0.0", port=port, debug=debug)
