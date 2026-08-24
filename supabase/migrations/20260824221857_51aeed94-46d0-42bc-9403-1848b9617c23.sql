INSERT INTO public.system_modules (module_key, label, enabled)
VALUES ('automacao', 'Automação de Fluxos', true)
ON CONFLICT (module_key) DO NOTHING;