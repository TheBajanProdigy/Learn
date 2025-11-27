// /skills/notepad_open_and_type.js

const skill = {
    name: 'notepad_open_and_type',
    description:
        'Open Notepad via Start menu, type a sample message, and save file.',
    expected_screen_patterns: [
        'Start menu appears',
        'Notepad window title bar visible',
        'Text area focused'
    ],
    steps: [
        {
            action: 'press_key',
            key: 'win',
            reason: 'Open the Start menu.'
        },
        {
            action: 'wait',
            ms: 800,
            reason: 'Wait for Start menu animation.'
        },
        {
            action: 'type_text',
            text: 'notepad',
            reason: 'Search for Notepad application.'
        },
        {
            action: 'wait',
            ms: 800,
            reason: 'Wait for search results.'
        },
        {
            action: 'press_key',
            key: 'enter',
            reason: 'Launch Notepad.'
        },
        {
            action: 'wait',
            ms: 1500,
            reason: 'Wait for Notepad window to appear.'
        },
        {
            action: 'type_text',
            text: 'Hello from the Windows AI Operator!',
            reason: 'Type a message in Notepad.'
        },
        {
            action: 'wait',
            ms: 500,
            reason: 'Pause before saving.'
        },
        {
            action: 'press_key',
            keys: ['ctrl', 's'],
            reason: 'Save the Notepad file.'
        }
    ]
};

export default skill;
