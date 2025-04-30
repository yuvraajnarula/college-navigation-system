FROM python:3.12-slim
COPY ./requirements.txt /app/requirements.txt
RUN apt-get clean
RUN apt-get update -y
RUN pip install -U pip
RUN pip install -r /app/requirements.txt
WORKDIR /app
COPY api /app/api
COPY db /app/db
RUN pip install -U coverage
ENV PYTHONPATH=${PYTHONPATH}:/app/api:/app/db