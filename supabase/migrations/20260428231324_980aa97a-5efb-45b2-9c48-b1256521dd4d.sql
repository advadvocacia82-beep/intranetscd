UPDATE public.intranet_agents
SET model = 'perplexity/sonar-pro'
WHERE model LIKE 'perplexity/llama%';