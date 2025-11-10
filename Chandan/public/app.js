// Form submission handler
document.getElementById('surveyForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const submitBtn = document.getElementById('submitBtn');
    const btnText = submitBtn.querySelector('.btn-text');
    const btnLoader = submitBtn.querySelector('.btn-loader');
    
    // Disable button and show loading
    submitBtn.disabled = true;
    btnText.style.display = 'none';
    btnLoader.style.display = 'inline';
    
    try {
        // Collect form data
        const formData = new FormData(e.target);
        const data = {};
        
        // Get all form fields
        for (let [key, value] of formData.entries()) {
            data[key] = value;
        }
        
        // Submit to API
        const response = await fetch('/api/submit', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify(data)
        });
        
        const result = await response.json();
        
        if (response.ok && result.ok) {
            // Show success message
            document.getElementById('successMessage').style.display = 'flex';
            document.getElementById('surveyForm').style.display = 'none';
            
            // Scroll to top
            window.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
            // Show error message
            const errorText = result.error || result.errors?.[0]?.msg || 'Submission failed. Please try again.';
            document.getElementById('errorText').textContent = errorText;
            document.getElementById('errorMessage').style.display = 'flex';
            
            // Re-enable button
            submitBtn.disabled = false;
            btnText.style.display = 'inline';
            btnLoader.style.display = 'none';
        }
    } catch (error) {
        document.getElementById('errorText').textContent = 'Network error. Please check your connection and try again.';
        document.getElementById('errorMessage').style.display = 'flex';
        
        // Re-enable button
        submitBtn.disabled = false;
        btnText.style.display = 'inline';
        btnLoader.style.display = 'none';
    }
});

// Auto-uppercase PAN
document.getElementById('pan')?.addEventListener('input', function(e) {
    e.target.value = e.target.value.toUpperCase();
});

