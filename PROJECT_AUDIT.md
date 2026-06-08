# INCI Analyzer — Full Project Audit & Technical Documentation

This document provides a comprehensive overview of the INCI Analyzer project, covering its architecture, screen-by-screen functionality, business logic, and integration points.

---

## 🏗 Architectural Summary

The application follows a **Modular Engine Architecture** with a clear separation between data resolution, analysis logic, and presentation.

### 1. Data Layer
- **Tier 1 (Local)**: High-speed local database of the most common ~600 ingredients.
- **Tier 2 (Remote)**: Supabase-hosted database for broader ingredient coverage and user-generated data.
- **Sync Engine**: Bi-directional synchronization between local Zustand state and Supabase PostgreSQL. Features a robust **Guest-to-User migration** logic that merges and deduplicates history and cosmetic bag data upon login.
- **Unknown Ingredient Logging**: Automatic tracking of ingredients missing from the DB to prioritize admin verification.

### 2. Analysis Engine
- **Normalizer**: Cleans raw INCI strings (removing water percentages, correcting common typos).
- **Router**: Directs products to specialized analyzers based on `productType`.
- **Specialized Analyzers**:
    - `SerumAnalyzer`: Focuses on active concentration and targeted delivery.
    - `CleanserAnalyzer`: Evaluates surfactant harshness and pH balance.
    - `HairAnalyzer`: Analyzes protein/moisture balance and silicone buildup.
- **Synergy Logic**: Deep analysis of cross-product interactions using both raw text patterns and parsed ingredient metadata.

---

## 📱 Screen-by-Screen Documentation

### 1. Home Screen ([HomeScreen.tsx](file:///c:/projects/inci-analyzer/src/screens/HomeScreen.tsx))
- **Purpose**: Central hub for navigation and personalization.
- **Interaction Flow**:
    1. User lands on Home.
    2. App checks for `onboardingCompleted`. If not, redirects to Onboarding.
    3. User selects a category (Face/Hair) or a specific analyzer.
- **I/O**:
    - *Input*: `UserProfile` from Zustand.
    - *Output*: Route change to `InputScreen` with specific `intent`.
- **Scenarios & Exceptions**:
    - **Offline**: Tips are loaded from local cache. If cache is empty, generic advice is shown.
    - **Missing Profile**: If skin type is not set, a "Complete Profile" banner appears.

### 2. Input Screen ([InputScreen.tsx](file:///c:/projects/inci-analyzer/src/screens/InputScreen.tsx))
- **Purpose**: Data acquisition for analysis.
- **Interaction Flow**:
    1. User chooses input method: Camera, Gallery, or Text.
    2. **Camera**: Opens `PhotoScannerModal`. User captures image.
    3. **OCR**: Tesseract.js processes image locally.
    4. **Result**: Extracted text is shown in a textarea for user confirmation.
- **Scenarios & Exceptions**:
    - **Low Light**: Scanner shows a warning to turn on flash.
    - **Bad OCR**: If no ingredients are found, system asks to retake photo or enter manually.
    - **Empty Input**: "Analyze" button is disabled until text length > 10.

### 3. Result Screen ([ResultScreen.tsx](file:///c:/projects/inci-analyzer/src/screens/ResultScreen.tsx))
- **Purpose**: Detailed product evaluation.
- **Interaction Flow**:
    1. Analysis starts (Normalizing -> Resolving DB -> Analyzing).
    2. Result is displayed with Score, Verdict, and Ingredient list.
    3. User can "Add to Cosmetic Bag" or "Rate Product".
- **I/O**:
    - *Input*: Raw composition string.
    - *Output*: `AnalysisResult` object.
- **Scenarios & Exceptions**:
    - **Unknown Ingredients**: Logged to Supabase for admin review. Shown as "Unknown" in UI.
    - **Network Error**: If remote DB fails, local Tier 1 DB is used as fallback.
    - **Pregnancy Warning**: If user is pregnant, any unsafe ingredients trigger a high-visibility red alert.

### 4. Cosmetic Bag ([CosmeticBagScreen.tsx](file:///c:/projects/inci-analyzer/src/screens/CosmeticBagScreen.tsx))
- **Purpose**: Routine management and synergy analysis.
- **Interaction Flow**:
    1. User views AM/PM tabs.
    2. Taps "Smart Analysis" to see Health Bar details.
    3. Can move items between routines or archive them.
- **Scenarios & Exceptions**:
    - **Conflict Detection**: Real-time check of all items in the current tab. Triggers yellow/red bar.
    - **Premium Check**: If user is not Premium, deep analysis details are blurred/locked.
    - **Empty Bag**: Shows a call-to-action to scan the first product.

### 5. Progress Screen ([ProgressScreen.tsx](file:///c:/projects/inci-analyzer/src/screens/ProgressScreen.tsx))
- **Purpose**: Long-term tracking and AI consultation.
- **Interaction Flow**:
    1. User logs daily state in `ProgressDiary`.
    2. View charts for 7/30 days.
    3. Opens Spirit AI for chat.
- **Scenarios & Exceptions**:
    - **AI Offline**: Spirit AI switches to "Local Mode" using a heuristic engine.
    - **Incomplete Data**: Charts show "Not enough data" until at least 3 logs are present.

---

## 🛠 Feature & Logic Matrix

| Feature | Technical Function | Business Logic | Integration |
| :--- | :--- | :--- | :--- |
| **INCI Analysis** | Regex + Parsed Array | Safety rating & Skintype matching | Local DB / Supabase |
| **Routine Synergy**| Cross-product conflict check | Active compatibility (Retinol/Acids) | Zustand Store |
| **OCR Scanning** | Tesseract.js + Convolution | Dynamic Contrast & Sharpening | Browser Camera API |
| **AI Verdicts** | LLM Integration | One-liner formula summary | Spirit AI Service |
| **Sync** | Delta-based Merge | Auto-merge Guest to Profile (Deduplicated) | Supabase Auth/DB |
| **Admin Panel** | Stats Aggregation | Priority queue via Unknown Log | Supabase RPC |

---

## 🔐 User Roles & Access Rights

| Role | Access Level | Permissions |
| :--- | :--- | :--- |
| **Guest** | Basic | Analysis (5/day), Local history, Manual input |
| **User** | Registered | Unlimited analysis (Base), Cloud sync, Community ratings |
| **Premium** | Full | Deep Synergy Analysis, Unlimited Spirit AI, Advanced Hair Analysis |
| **Admin** | System | Global stats, User management, DB verification, Feature flags |

---

## 🔌 External Services & Technical Functions

- **Supabase (Auth/DB)**: Handles identity management and cloud-native data persistence.
- **OpenFoodFacts API**: Source for barcode-to-composition resolution.
- **Tesseract.js**: Performs client-side OCR to reduce server costs and ensure privacy.
- **Framer Motion**: Handles complex UI transitions and onboarding step logic.
- **Spirit AI Engine**: Context-aware LLM logic for seasonal tips and routine analysis.

