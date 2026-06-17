document.addEventListener('DOMContentLoaded', () => {
    // DOM Elements
    const expressionScreen = document.getElementById('expression-screen');
    const resultScreen = document.getElementById('result-screen');
    const themeToggle = document.getElementById('theme-toggle');
    const historyToggle = document.getElementById('history-toggle');
    const historyPanel = document.getElementById('history-panel');
    const calculatorContainer = document.querySelector('.calculator-container');
    const historyList = document.getElementById('history-list');
    const clearHistoryBtn = document.getElementById('clear-history');
    const keypad = document.querySelector('.keypad');

    // Application State Variables
    let currentInput = '';
    let currentExpression = '';
    let isResultDisplayed = false;
    let history = JSON.parse(localStorage.getItem('calc_history')) || [];

    // Initialize application state
    updateHistoryUI();

    // -----------------------------------------------------------------
    // THEME CONFIGURATION
    // -----------------------------------------------------------------
    themeToggle.addEventListener('click', () => {
        if (document.body.classList.contains('dark-theme')) {
            document.body.classList.replace('dark-theme', 'light-theme');
        } else {
            document.body.classList.replace('light-theme', 'dark-theme');
        }
    });

    // -----------------------------------------------------------------
    // HISTORY INTERACTION PANEL
    // -----------------------------------------------------------------
    historyToggle.addEventListener('click', () => {
        historyPanel.classList.toggle('open');
        calculatorContainer.classList.toggle('has-history');
    });

    clearHistoryBtn.addEventListener('click', () => {
        history = [];
        localStorage.setItem('calc_history', JSON.stringify(history));
        updateHistoryUI();
    });

    // -----------------------------------------------------------------
    // CALCULATOR INPUT CORE LOGIC
    // -----------------------------------------------------------------
    keypad.addEventListener('click', (e) => {
        const target = e.target;
        if (!target.classList.contains('btn')) return;

        const value = target.getAttribute('data-value');
        const action = target.getAttribute('data-action');

        if (value) handleInput(value);
        if (action) handleAction(action);
    });

    function handleInput(value) {
        // If an operation finished and a number is added without an operator, start clean
        if (isResultDisplayed && !isNaN(value) || isResultDisplayed && value === '(') {
            currentInput = '';
            isResultDisplayed = false;
        } else if (isResultDisplayed) {
            isResultDisplayed = false; // Continue calculating using old output
        }

        const lastChar = currentInput.slice(-1);

        // Prevent redundant decimal entries in a numerical block
        if (value === '.') {
            const parts = currentInput.split(/[\+\-\×\÷\(\)]/);
            const currentChunk = parts[parts.length - 1];
            if (currentChunk.includes('.')) return;
            if (currentInput === '' || /[\+\-\×\÷\(]$/.test(currentInput)) {
                currentInput += '0';
            }
        }

        // Prevent sequential operator redundancies or dangling expressions
        if (['+', '-', '×', '÷'].includes(value)) {
            if (currentInput === '' && value !== '-') return; // block leading division/multiplication
            if (['+', '-', '×', '÷'].includes(lastChar)) {
                currentInput = currentInput.slice(0, -1); // Swap trailing operator
            }
        }

        currentInput += value;
        updateDisplay();
    }

    function handleAction(action) {
        switch (action) {
            case 'clear':
                currentInput = '';
                currentExpression = '';
                isResultDisplayed = false;
                updateDisplay();
                break;
            case 'backspace':
                if (isResultDisplayed) {
                    currentExpression = '';
                    isResultDisplayed = false;
                } else {
                    currentInput = currentInput.slice(0, -1);
                }
                updateDisplay();
                break;
            case 'calculate':
                executeCalculation();
                break;
        }
    }

    function updateDisplay() {
        // Normalize displays to look clear to human eye
        resultScreen.textContent = currentInput || '0';
        expressionScreen.textContent = currentExpression;
        
        // Horizontal scroll to support extremely long inputs elegantly
        resultScreen.scrollLeft = resultScreen.scrollWidth;
    }

    // -----------------------------------------------------------------
    // MATH ENGINE & EVALUATION
    // -----------------------------------------------------------------
    function executeCalculation() {
        if (!currentInput) return;

        let sanitzedExpr = currentInput;
        // Map display operators to parseable javascript entities
        sanitzedExpr = sanitzedExpr.replace(/×/g, '*').replace(/÷/g, '/');

        // Automatic safety evaluation for implicit parentheses multiplication syntax e.g 5(2) -> 5*(2)
        sanitzedExpr = sanitzedExpr.replace(/(\d)(\()/g, '$1*$2');
        sanitzedExpr = sanitzedExpr.replace(/(\))(\d)/g, '$1*$2');

        // Parse percentages gracefully (e.g., 5% -> 5/100)
        sanitzedExpr = sanitzedExpr.replace(/(\d+(\.\d+)?)%/g, '($1/100)');

        try {
            // Safe mathematical context validation check before triggering global evaluation
            if (/[^0-9\+\-\*\/\(\)\. ]/.test(sanitzedExpr)) {
                throw new Error("Invalid Characters");
            }

            let result = eval(sanitzedExpr);

            if (result === Infinity || result === -Infinity) {
                throw new Error("Cannot divide by zero");
            }
            if (isNaN(result)) {
                throw new Error("Invalid Expression");
            }

            // Clean up float-point representation issues
            result = parseFloat(result.toFixed(10));

            currentExpression = `${currentInput} =`;
            
            // Log entry into history schema
            pushToHistory(currentInput, result);

            currentInput = result.toString();
            isResultDisplayed = true;
            updateDisplay();

        } catch (error) {
            resultScreen.textContent = 'Error';
            expressionScreen.textContent = '';
            currentInput = '';
            isResultDisplayed = false;
        }
    }

    function pushToHistory(expr, res) {
        history.unshift({ expression: expr, result: res });
        if (history.length > 10) history.pop(); // Cap history pool index size
        localStorage.setItem('calc_history', JSON.stringify(history));
        updateHistoryUI();
    }

    function updateHistoryUI() {
        historyList.innerHTML = '';
        if (history.length === 0) {
            historyList.innerHTML = '<li class="empty-msg">No history yet</li>';
            return;
        }

        history.forEach((item, index) => {
            const li = document.createElement('li');
            li.className = 'history-item';
            li.tabIndex = 0; // Accessible focus targeting
            li.innerHTML = `
                <div class="hist-expr">${item.expression} =</div>
                <div class="hist-res">${item.result}</div>
            `;
            
            // Allows user to click a history log entry to resume calculation using that snapshot
            li.addEventListener('click', () => loadHistoryItem(item));
            li.addEventListener('keydown', (e) => { if (e.key === 'Enter') loadHistoryItem(item); });
            historyList.appendChild(li);
        });
    }

    function loadHistoryItem(item) {
        currentInput = item.result.toString();
        currentExpression = `${item.expression} =`;
        isResultDisplayed = true;
        updateDisplay();
    }

    // -----------------------------------------------------------------
    // KEYBOARD ACCESS MAPPER
    // -----------------------------------------------------------------
    document.addEventListener('keydown', (e) => {
        const key = e.key;

        // Number Mapping
        if (/[0-9.]/.test(key)) {
            handleInput(key);
            triggerButtonVisualFeedback(key);
            return;
        }

        // Operational Operators
        if (key === '+') { handleInput('+'); triggerButtonVisualFeedback('+'); }
        if (key === '-') { handleInput('-'); triggerButtonVisualFeedback('-'); }
        if (key === '*') { handleInput('×'); triggerButtonVisualFeedback('×'); }
        if (key === '/') { e.preventDefault(); handleInput('÷'); triggerButtonVisualFeedback('÷'); }
        if (key === '%') { handleInput('%'); triggerButtonVisualFeedback('%'); }
        if (key === '(') { handleInput('('); triggerButtonVisualFeedback('('); }
        if (key === ')') { handleInput(')'); triggerButtonVisualFeedback(')'); }

        // Action Keys
        if (key === 'Enter' || key === '=') { 
            e.preventDefault(); 
            executeCalculation(); 
            triggerButtonVisualFeedback('calculate', true);
        }
        if (key === 'Backspace') { 
            handleAction('backspace'); 
            triggerButtonVisualFeedback('backspace', true);
        }
        if (key === 'Escape') { 
            handleAction('clear'); 
            triggerButtonVisualFeedback('clear', true);
        }
    });

    // Helper UI function to map keyboard inputs directly down to native CSS button click scale-downs
    function triggerButtonVisualFeedback(identifier, isAction = false) {
        let querySelector = '';
        if (isAction) {
            querySelector = `.btn[data-action="${identifier}"]`;
        } else {
            querySelector = `.btn[data-value="${identifier}"]`;
        }

        const button = document.querySelector(querySelector);
        if (button) {
            button.classList.add('active');
            button.click(); // Fires event logic + safely drops active state classes
            setTimeout(() => button.classList.remove('active'), 80);
        }
    }
});