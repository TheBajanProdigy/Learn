# Learn


A vision-driven AI agent that uses a **bounded region of your Windows screen** like a human:
- Sees via screenshots
- Thinks via a vision-capable LLM
- Acts via mouse + keyboard automation
- Learns reusable skills

> ?? **WARNING:** This code can control your mouse and keyboard.  
> Start in **training/simulation** mode before giving it real control.

---

## Features

- Define a rectangular **workspace** (x, y, width, height)
- Capture that region as screenshots every loop
- Send screenshot + recent action history to a **vision LLM**
- Receive strict JSON actions like:
  ```json
  {
    "action": "mouse_click",
    "x": 320,
    "y": 140,
    "reason": "This looks like the Notepad icon."
  }
